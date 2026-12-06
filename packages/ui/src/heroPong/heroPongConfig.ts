/**
 * THE PING PONG HERO ATTACK (a meme; rarity not decided yet, built with four looks like a Legendary): its tuned values,
 * its pure timeline, the pure geometry (the hero's spots round the board, the net, the paddles' contact points, the drop
 * shot's landing, the scoreboard and the GAME stamp), the pure pose of the striking PORTRAIT, the pure path of the ball
 * and the camera.
 *
 * THE SIGNATURE: the striking hero whips out a paddle and plays a rally on the board. The PORTRAIT itself moves: after
 * each of its hits it shuffles (a small hop, a tilt, a shadow) to a new spot and arrives just as the return reaches it;
 * every return is aimed at where the paddle WILL be, so every return meets the paddle. The target stays in its slot (it
 * gets a paddle from Tier 2 and may lunge with it). Meme style on purpose: a drawn paddle, ball and net, comic sound words
 * and a scoreboard.
 *
 * FOUR TIERS on the shared thresholds (`attackTier`: a knockout always plays Tier 4):
 *  - Tier 1 THE SERVE: a toss, one serve, one bounce on the board, BONK on the target's face (THE impact); the ball pings
 *    off and away.
 *  - Tier 2 THE DROP SHOT: a net pops up, the target gets a paddle and returns once, then the hero taps a soft floater just
 *    over the net ("drop shot..."), it lands with a plink, the target lunges and misses, and the ball dribbles in
 *    shrinking bounces (plink, plink, plk) into the target's face: a small "boop." (THE impact).
 *  - Tier 3 THE SMASH: a fast rally (POK, PIK, TOK) that speeds up, with ball trails, then a SMASH that sticks the ball in
 *    the target's portrait (THE impact) for a beat before it pops out.
 *  - Tier 4 MATCH POINT: a scoreboard at 10 : 10, a long rally speeding up, a slow lob while the board dims, the hero's
 *    paddle grows huge, a flaming MEGA SMASH (THE impact), the target's paddle snaps in half, the score flips to 11 : 10
 *    and a red GAME! stamp slams down once the shock ring has faded (so the two never overlap).
 *
 * The slow lob is authored slow (the ball simply travels slowly); the clock never slows or stops. Every point the
 * portrait visits is kept on screen, the hit point never leaves the target, flat 2D.
 */
import { configStore } from '../heroAttack/configStore';
import { clamp, clamp01, easeInOutSine, easeOutCubic, spring, type Pt } from '../heroAttack/easing';
import {
  HERO_ATTACK_TIER_THRESHOLDS, TIERS, reducedAttackTimeline, attackTier, type AttackTierContext, type TierNum,
} from '../heroAttack/tiers';

export { TIERS };
export type { TierNum };

export const PONG_KINDS = ['serve', 'drop', 'smash', 'match'] as const;
export type PongKind = (typeof PONG_KINDS)[number];

/** Each tier's look. */
export function pongKind(tier: TierNum): PongKind { return PONG_KINDS[tier - 1]!; }

/** The tier dial groups the tuner shows (`t1` ... `t4`). */
export const PONG_LEVELS = ['t1', 't2', 't3', 't4'] as const;

export const PONG_TIER_SUFFIXES = ['ReadyMs', 'Shots', 'ShotMs', 'Speedup', 'HoldMs', 'ReturnMs', 'Zoom', 'Punch', 'Shake', 'Burst', 'Rings', 'Dim'] as const;
export type PongTierSuffix = (typeof PONG_TIER_SUFFIXES)[number];
type TierKey = `t${TierNum}${PongTierSuffix}`;

interface GlobalConfig {
  tier2At: number; tier3At: number; tier4At: number;
  absorbMs: number;
  ballSize: number;
  paddleSize: number;
  reach: number;
  hold: number;
  arc: number;
  tossHeight: number;
  minShotMs: number;
  roam: number;
  hop: number;
  tilt: number;
  minMoveMs: number;
  netSize: number;
  dropFloatMs: number;
  dropDribbleMs: number;
  dropHeight: number;
  smashMs: number;
  stickMs: number;
  popMs: number;
  lobMs: number;
  lobHeight: number;
  smashLift: number;
  giantPaddle: number;
  fireSize: number;
  gameDelayMs: number;
  trailMs: number;
  wordSize: number;
  scoreSize: number;
  knockPx: number;
  squash: number;
  shakeMs: number;
  zoomOutMs: number;
  reducedFadeMs: number;
  colorBall: string;
  colorFlash: string;
  colorFire: string;
  colorWord: string;
  colorTik: string;
  colorBig: string;
  colorGame: string;
  colorPlayer: string;
  colorFoe: string;
  sfxPaddleClip: string; sfxPaddleGain: number; sfxPaddleRate: number;
  sfxTableClip: string; sfxTableGain: number; sfxTableRate: number;
  sfxSmashClip: string; sfxSmashGain: number; sfxSmashRate: number;
  sfxWhooshClip: string; sfxWhooshGain: number; sfxWhooshRate: number;
  sfxBoomClip: string; sfxBoomGain: number; sfxBoomRate: number;
  sfxSnapClip: string; sfxSnapGain: number; sfxSnapRate: number;
  sfxOohClip: string; sfxOohGain: number; sfxOohRate: number;
  sfxRoarClip: string; sfxRoarGain: number; sfxRoarRate: number;
  sfxDuck: number;
  previewDamage: number;
  previewParts: number;
}
export type HeroPongConfig = GlobalConfig & Record<TierKey, number>;

export const HERO_PONG_COLOR_KEYS = [
  'colorBall', 'colorFlash', 'colorFire', 'colorWord', 'colorTik', 'colorBig', 'colorGame', 'colorPlayer', 'colorFoe',
] as const;
export const HERO_PONG_CLIP_KEYS = [
  'sfxPaddleClip', 'sfxTableClip', 'sfxSmashClip', 'sfxWhooshClip', 'sfxBoomClip', 'sfxSnapClip', 'sfxOohClip', 'sfxRoarClip',
] as const;
export type HeroPongStrKey = (typeof HERO_PONG_COLOR_KEYS)[number] | (typeof HERO_PONG_CLIP_KEYS)[number];
export type HeroPongNumKey = Exclude<keyof HeroPongConfig, HeroPongStrKey>;

/** Per tier: [Tiers 1, 2, 3, 4]. A dial a tier's look does not use is ignored there (the tuner says which). */
const TIER_DEFAULTS: Record<PongTierSuffix, [number, number, number, number]> = {
  ReadyMs: [380, 360, 340, 340],
  Shots: [1, 2, 6, 9],
  ShotMs: [440, 420, 380, 340],
  Speedup: [1, 0.92, 0.84, 0.86],
  HoldMs: [520, 640, 560, 1300],
  ReturnMs: [380, 420, 420, 460],
  Zoom: [0.02, 0.025, 0.04, 0.065],
  Punch: [0.012, 0.01, 0.025, 0.05],
  Shake: [3, 3, 10, 20],
  Burst: [0.8, 0.5, 1.3, 2],
  Rings: [1, 1, 2, 4],
  Dim: [0.1, 0.12, 0.16, 0.42],
};

export const PONG_TIER_RANGES: Record<PongTierSuffix, [number, number, number]> = {
  ReadyMs: [120, 1000, 10],
  Shots: [1, 14, 1],
  ShotMs: [120, 1000, 10],
  Speedup: [0.6, 1, 0.01],
  HoldMs: [0, 2500, 10],
  ReturnMs: [0, 1500, 10],
  Zoom: [0, 0.2, 0.005],
  Punch: [0, 0.1, 0.001],
  Shake: [0, 40, 0.5],
  Burst: [0, 3, 0.05],
  Rings: [0, 6, 1],
  Dim: [0, 0.7, 0.01],
};

const tierDefaults = Object.fromEntries(TIERS.flatMap((t) => PONG_TIER_SUFFIXES.map((s) => [`t${t}${s}`, TIER_DEFAULTS[s][t - 1]]))) as Record<TierKey, number>;

export const HERO_PONG_DEFAULTS: HeroPongConfig = {
  ...HERO_ATTACK_TIER_THRESHOLDS,
  absorbMs: 180,
  ballSize: 0.4,
  paddleSize: 0.95,
  reach: 1.5,
  hold: 0.45,
  arc: 1.15,
  tossHeight: 1.3,
  minShotMs: 120,
  roam: 1,
  hop: 0.22,
  tilt: 8,
  minMoveMs: 190,
  netSize: 1,
  dropFloatMs: 500,
  dropDribbleMs: 640,
  dropHeight: 1.6,
  smashMs: 140,
  stickMs: 560,
  popMs: 420,
  lobMs: 920,
  lobHeight: 3.2,
  smashLift: 1.7,
  giantPaddle: 2.3,
  fireSize: 1,
  gameDelayMs: 640,
  trailMs: 22,
  wordSize: 1,
  scoreSize: 1,
  knockPx: 16,
  squash: 0.1,
  shakeMs: 320,
  zoomOutMs: 440,
  reducedFadeMs: 260,
  colorBall: '#fff3e0',
  colorFlash: '#fff6e6',
  colorFire: '#ff7a1f',
  colorWord: '#ffffff',
  colorTik: '#cfe8ff',
  colorBig: '#ffe14d',
  colorGame: '#ff3b3b',
  colorPlayer: '#ffcf5a',
  colorFoe: '#ff6a5a',
  // Own ElevenLabs clips (2026-12-06): the paddle's pok, the table's tik and the smash; the rest are shared sports clips.
  sfxPaddleClip: 'fx/pong-paddle', sfxPaddleGain: 0.7, sfxPaddleRate: 1,
  sfxTableClip: 'fx/pong-table', sfxTableGain: 0.5, sfxTableRate: 1,
  sfxSmashClip: 'fx/pong-smash', sfxSmashGain: 0.85, sfxSmashRate: 1,
  sfxWhooshClip: 'fx/stereogenicstudio-swish-swoosh-woosh-sfx-27-357164-3', sfxWhooshGain: 0.3, sfxWhooshRate: 1.1,
  // The boom is a SHARED clip (always decoded on a phone), so it costs the phone audio budget nothing.
  sfxBoomClip: 'fx/universfield-ground-impact-352053', sfxBoomGain: 0.5, sfxBoomRate: 1.05,
  sfxSnapClip: 'fx/universfield-whip-snap-242215', sfxSnapGain: 0.45, sfxSnapRate: 1.2,
  sfxOohClip: 'fx/bball-ooh', sfxOohGain: 0.5, sfxOohRate: 1,
  sfxRoarClip: 'fx/soccer-goal-roar', sfxRoarGain: 0.5, sfxRoarRate: 1,
  sfxDuck: 0.6,
  previewDamage: 12,
  previewParts: 4,
  ...tierDefaults,
};

const GLOBAL_RANGES: Record<Exclude<keyof GlobalConfig, HeroPongStrKey>, [number, number, number]> = {
  tier2At: [2, 40, 1], tier3At: [2, 60, 1], tier4At: [2, 80, 1],
  absorbMs: [60, 600, 10],
  ballSize: [0.15, 0.8, 0.01],
  paddleSize: [0.4, 2, 0.01],
  reach: [0.8, 3, 0.05],
  hold: [0, 1.5, 0.01],
  arc: [0, 3, 0.05],
  tossHeight: [0, 3, 0.05],
  minShotMs: [60, 400, 10],
  roam: [0, 2, 0.05],
  hop: [0, 1, 0.01],
  tilt: [0, 30, 0.5],
  minMoveMs: [60, 600, 10],
  netSize: [0, 2, 0.05],
  dropFloatMs: [150, 1500, 10],
  dropDribbleMs: [150, 1500, 10],
  dropHeight: [0.3, 4, 0.05],
  smashMs: [60, 500, 10],
  stickMs: [0, 1500, 10],
  popMs: [100, 1200, 10],
  lobMs: [200, 2000, 10],
  lobHeight: [0.5, 6, 0.05],
  smashLift: [0, 4, 0.05],
  giantPaddle: [1, 4, 0.05],
  fireSize: [0, 3, 0.05],
  gameDelayMs: [0, 1500, 10],
  trailMs: [10, 120, 1],
  wordSize: [0, 2.5, 0.05],
  scoreSize: [0, 2.5, 0.05],
  knockPx: [0, 60, 1],
  squash: [0, 0.3, 0.01],
  shakeMs: [0, 1200, 10],
  zoomOutMs: [60, 1500, 10],
  reducedFadeMs: [60, 1000, 10],
  sfxPaddleGain: [0, 2, 0.05], sfxPaddleRate: [0.5, 2.5, 0.01],
  sfxTableGain: [0, 2, 0.05], sfxTableRate: [0.5, 2.5, 0.01],
  sfxSmashGain: [0, 2, 0.05], sfxSmashRate: [0.5, 2.5, 0.01],
  sfxWhooshGain: [0, 2, 0.05], sfxWhooshRate: [0.5, 2.5, 0.01],
  sfxBoomGain: [0, 2, 0.05], sfxBoomRate: [0.5, 2.5, 0.01],
  sfxSnapGain: [0, 2, 0.05], sfxSnapRate: [0.5, 2.5, 0.01],
  sfxOohGain: [0, 2, 0.05], sfxOohRate: [0.5, 2.5, 0.01],
  sfxRoarGain: [0, 2, 0.05], sfxRoarRate: [0.5, 2.5, 0.01],
  sfxDuck: [0, 1, 0.05],
  previewDamage: [1, 60, 1],
  previewParts: [1, 8, 1],
};

export const HERO_PONG_RANGES: Record<HeroPongNumKey, [number, number, number]> = {
  ...GLOBAL_RANGES,
  ...(Object.fromEntries(TIERS.flatMap((t) => PONG_TIER_SUFFIXES.map((s) => [`t${t}${s}`, PONG_TIER_RANGES[s]]))) as Record<TierKey, [number, number, number]>),
};

/** Hard caps (whatever the tuner says). */
export const PONG_CAPS = { shakePx: 40, shots: 14 } as const;

const store = configStore<HeroPongConfig>({
  key: 'ascent.heropong.v2', defaults: HERO_PONG_DEFAULTS, ranges: HERO_PONG_RANGES,
  colorKeys: HERO_PONG_COLOR_KEYS, clipKeys: HERO_PONG_CLIP_KEYS, previewKeys: ['previewDamage', 'previewParts'],
});
export const heroPongStore = store;
export const getHeroPongConfig = store.get;
export const clampHeroPongValue = store.clamp;
export const sanitizeHeroPongConfig = store.sanitize;
export const heroPongConfigJson = store.json;
/** The preview speed hook (Recruit + the Collection read one per style). Always 1: the tuner has no speed buttons. */
export function heroPongPreviewSpeed(): number { return 1; }

export function pongTierDials(tier: TierNum, c: HeroPongConfig = store.get()): Record<PongTierSuffix, number> {
  return Object.fromEntries(PONG_TIER_SUFFIXES.map((s) => [s, c[`t${tier}${s}`]])) as Record<PongTierSuffix, number>;
}

// ─── the pure plan ─────────────────────────────────────────────────────────────────────────────────────────────

export interface PongPlanInput extends AttackTierContext {
  leadIn?: number;
  total: number;
  reduced?: boolean;
}

/** One rally shot: who hits it and when it leaves / arrives. */
export interface PongShot { from: 'A' | 'T'; t0: number; t1: number }

export interface PongPlan {
  reduced: boolean;
  tier: TierNum;
  kind: PongKind;
  k: number;
  total: number;
  chargeAt: number;
  absorbEnd: number;
  /** The serve toss goes up (every tier opens with a serve). */
  tossAt: number;
  /** The serve is struck. */
  startAt: number;
  /** The net (and the target's paddle) pop up (Tiers 2-4; null on Tier 1). */
  netAt: number | null;
  shots: PongShot[];
  /** Tier 2: the drop shot (struck, lands just over the net, reaches the target's face). */
  drop: { t0: number; land: number; t1: number } | null;
  /** Tier 4: the target's slow lob (struck at `t0`, comes down onto the giant paddle at `t1`). */
  lob: { t0: number; t1: number } | null;
  /** Tiers 3-4: the smash (struck at `t0`, in the portrait at `t1` = the impact). */
  smash: { t0: number; t1: number } | null;
  /** Every time the HERO hits (each one taken from a new spot). */
  contacts: number[];
  /** Every bounce on the board (a "tik"). */
  bounces: number[];
  /** THE impact. The blow lands here, once. */
  impactAt: number;
  /** Tiers 3-4: the ball pops back out of the portrait. */
  popAt: number | null;
  /** Tier 4: the GAME! stamp slams down (after the shock ring has faded). */
  gameAt: number | null;
  /** The portrait heads home, and is home. */
  homeAt: number;
  homeEnd: number;
  endAt: number;
  // the looks
  zoom: number;
  punch: number;
  shakePx: number;
  burst: number;
  rings: number;
  dim: number;
}

/** The impact's rings: the first lives RING_MS, each next one RING_STEP_MS longer and RING_DELAY_MS later (the scene draws them). */
export const RING_MS = 360;
export const RING_STEP_MS = 60;
export const RING_DELAY_MS = 50;
/** When the last impact ring (and Tier 4's fire ring) has faded, after the impact. */
export function ringsLifeMs(rings: number): number {
  const n = clamp(Math.round(rings), 1, 6);
  return Math.max(510, RING_MS + (RING_STEP_MS + RING_DELAY_MS) * (n - 1));
}

/** A rally: `n` shots alternating from the hero, each `speedup` times the last (never under `min`). */
export function rally(t0: number, n: number, first: number, speedup: number, min: number): PongShot[] {
  const out: PongShot[] = [];
  let t = t0, d = first;
  for (let i = 0; i < n; i++) {
    const dur = Math.max(min, d);
    out.push({ from: i % 2 ? 'T' : 'A', t0: t, t1: t + dur });
    t += dur; d *= speedup;
  }
  return out;
}

/** Where a shot bounces (fraction of its flight). */
export const BOUNCE_AT = 0.56;
/** The drop shot's dribble: where each little hop ends (fraction of the dribble) and its height (fraction of the first). */
export const DRIBBLE_HOPS = [0.38, 0.66, 0.84, 1] as const;
export const DRIBBLE_AMPS = [1, 0.46, 0.17, 0.06] as const;

/** The whole attack, in base ms. Pure and deterministic. */
export function pongPlan(input: PongPlanInput, c: HeroPongConfig = store.get()): PongPlan {
  const total = Math.max(0, Math.round(input.total));
  const tier = attackTier(total, input, c); // a knockout always plays the shared Tier 4
  const kind = pongKind(tier);
  const L = pongTierDials(tier, c);
  const k = (tier - 1) / 3;
  const looks = {
    tier, kind, k, total, zoom: L.Zoom, punch: L.Punch, shakePx: clamp(L.Shake, 0, PONG_CAPS.shakePx), burst: L.Burst, rings: Math.round(L.Rings), dim: L.Dim,
  };
  if (input.reduced) {
    const r = reducedAttackTimeline(input.leadIn ?? 0, c.reducedFadeMs);
    const at = r.impactAt;
    return {
      ...looks, reduced: true, chargeAt: at, absorbEnd: at, tossAt: at, startAt: at, netAt: null, shots: [], drop: null, lob: null, smash: null,
      contacts: [], bounces: [], impactAt: at, popAt: null, gameAt: null, homeAt: at, homeEnd: at, endAt: r.endAt,
      zoom: 0, punch: 0, shakePx: 0, burst: 0, rings: 0, dim: 0,
    };
  }
  const chargeAt = Math.max(0, input.leadIn ?? 0);
  const absorbEnd = chargeAt + c.absorbMs;
  const ready = Math.max(L.ReadyMs, c.absorbMs * 0.6);
  const startAt = chargeAt + ready;
  const tossAt = chargeAt + Math.min(120, ready * 0.3);
  const min = Math.max(60, c.minShotMs);
  // Shot counts: Tier 1 one serve; Tier 2 the serve and the return; Tier 3 EVEN (the last return comes back to the hero,
  // who smashes it); Tier 4 ODD (the last shot goes to the target, who lobs it back).
  let n = clamp(Math.round(L.Shots), 1, PONG_CAPS.shots);
  if (kind === 'serve') n = 1;
  if (kind === 'drop') n = 2;
  if (kind === 'smash' && n % 2) n = Math.min(PONG_CAPS.shots, n + 1);
  if (kind === 'match' && n % 2 === 0) n = Math.min(PONG_CAPS.shots - 1, n + 1);
  const shots = rally(startAt, n, Math.max(min, L.ShotMs), clamp(L.Speedup, 0.5, 1), min);
  const rallyEnd = shots[shots.length - 1]!.t1;
  const contacts = shots.filter((s) => s.from === 'A').map((s) => s.t0);
  const bounces = shots.map((s) => s.t0 + (s.t1 - s.t0) * BOUNCE_AT);
  let drop: PongPlan['drop'] = null, lob: PongPlan['lob'] = null, smash: PongPlan['smash'] = null;
  let impactAt: number, popAt: number | null = null, gameAt: number | null = null;
  if (kind === 'serve') {
    impactAt = rallyEnd;
  } else if (kind === 'drop') {
    const t0 = rallyEnd;
    const land = t0 + c.dropFloatMs;
    const t1 = land + c.dropDribbleMs;
    drop = { t0, land, t1 };
    contacts.push(t0);
    bounces.push(land, ...DRIBBLE_HOPS.slice(0, -1).map((h) => land + (t1 - land) * h));
    impactAt = t1;
  } else if (kind === 'smash') {
    smash = { t0: rallyEnd, t1: rallyEnd + c.smashMs };
    contacts.push(smash.t0);
    impactAt = smash.t1;
    popAt = impactAt + c.stickMs;
  } else {
    lob = { t0: rallyEnd, t1: rallyEnd + c.lobMs };
    smash = { t0: lob.t1, t1: lob.t1 + c.smashMs };
    contacts.push(smash.t0);
    impactAt = smash.t1;
    popAt = impactAt + c.stickMs;
    // The GAME! stamp waits for the shock rings to fade (so the two never overlap).
    gameAt = impactAt + Math.max(c.gameDelayMs, ringsLifeMs(L.Rings));
  }
  const after = Math.max(impactAt + L.HoldMs, popAt !== null ? popAt + c.popMs * 0.6 : 0, gameAt !== null ? gameAt + 600 : 0);
  const homeAt = after;
  const homeEnd = homeAt + L.ReturnMs;
  return {
    ...looks, reduced: false, chargeAt, absorbEnd, tossAt, startAt, netAt: kind === 'serve' ? null : chargeAt + 60, shots, drop, lob, smash,
    contacts, bounces: bounces.sort((a, b) => a - b), impactAt, popAt, gameAt, homeAt, homeEnd, endAt: homeEnd + 60,
  };
}

export type PongCueKind = 'charge' | 'net' | 'toss' | 'hit' | 'bounce' | 'drop' | 'lunge' | 'lob' | 'grow' | 'smash' | 'impact' | 'pop' | 'game' | 'home' | 'end';
export interface PongCue { at: number; kind: PongCueKind; i: number }

/** When the giant paddle starts to grow (Tier 4). */
export function growAt(p: PongPlan): number | null { return p.lob ? p.lob.t0 + (p.lob.t1 - p.lob.t0) * 0.3 : null; }

/** Every beat the runner fires, in time order. The blow lands on `impact`, once. */
export function pongCues(p: PongPlan): PongCue[] {
  const out: PongCue[] = [];
  if (!p.reduced) {
    out.push({ at: p.chargeAt, kind: 'charge', i: 0 });
    if (p.netAt !== null) out.push({ at: p.netAt, kind: 'net', i: 0 });
    out.push({ at: p.tossAt, kind: 'toss', i: 0 });
    p.shots.forEach((s, i) => out.push({ at: s.t0, kind: 'hit', i }));
    p.bounces.forEach((at, i) => out.push({ at, kind: 'bounce', i }));
    if (p.drop) {
      out.push({ at: p.drop.t0, kind: 'drop', i: 0 });
      out.push({ at: p.drop.land - 150, kind: 'lunge', i: 0 });
    }
    if (p.lob) { out.push({ at: p.lob.t0, kind: 'lob', i: 0 }); out.push({ at: growAt(p)!, kind: 'grow', i: 0 }); }
    if (p.smash) out.push({ at: p.smash.t0, kind: 'smash', i: 0 });
    if (p.popAt !== null) out.push({ at: p.popAt, kind: 'pop', i: 0 });
    if (p.gameAt !== null) out.push({ at: p.gameAt, kind: 'game', i: 0 });
    out.push({ at: p.homeAt, kind: 'home', i: 0 });
  }
  out.push({ at: p.impactAt, kind: 'impact', i: 0 });
  out.push({ at: p.endAt, kind: 'end', i: 0 });
  // A stable sort: at the same ms the listed order holds (the impact before a bounce that shares its time).
  return out.map((q, idx) => ({ q, idx })).sort((a, b) => a.q.at - b.q.at || a.idx - b.idx).map((x) => x.q);
}

// ─── the pure geometry ─────────────────────────────────────────────────────────────────────────────────────────

export interface Frame { x0: number; y0: number; x1: number; y1: number }

export interface PongGeo {
  /** Unit vector striker -> target, its normal, and the distance. */
  u: Pt; n: Pt; dist: number;
  /** The hero's spots (offsets from its slot, screen px), one per contact (cycled). */
  spots: Pt[];
  /** The net: its centre (ground), its half length (px), its base angle (radians) and height (px). */
  net: { at: Pt; half: number; angle: number; height: number };
  /** Tier 2: where the drop shot lands (just over the net), and the face it dribbles into. */
  land: Pt; face: Pt;
  /** Tier 1: the point on the target's face the serve hits. */
  bonk: Pt;
  /** The scoreboard (Tier 4) and the GAME! stamp. */
  score: Pt; game: Pt;
  /** The target's centre (the hit point never leaves it). */
  hit: Pt;
}

export function clampToFrame(p: Pt, f: Frame | null, m: number): Pt {
  if (!f) return p;
  const mx = Math.min(m, (f.x1 - f.x0) / 2), my = Math.min(m, (f.y1 - f.y0) / 2);
  return { x: clamp(p.x, f.x0 + mx, f.x1 - mx), y: clamp(p.y, f.y0 + my, f.y1 - my) };
}

const unit = (v: Pt): Pt => { const l = Math.hypot(v.x, v.y); return l > 1e-6 ? { x: v.x / l, y: v.y / l } : { x: 0, y: -1 }; };

/** The hero's spots round the board, in (forward along the line, sideways) striker radii; scaled by `roam`. */
export const HERO_SPOTS: readonly [number, number][] = [[0.55, 0.85], [1.45, -0.7], [0.7, -1.45], [1.8, 0.45], [1.05, 1.5], [1.95, -1.05]];

export function pongGeo(a: Pt, d: Pt, aR: number, dR: number, frame: Frame | null, c: HeroPongConfig = store.get()): PongGeo {
  const dx = d.x - a.x, dy = d.y - a.y;
  const dist = Math.max(1, Math.hypot(dx, dy));
  const u = unit({ x: dx, y: dy });
  const n = { x: -u.y, y: u.x };
  // Never roam so far forward that the hero's paddle crowds the target's.
  const maxF = Math.max(0, (dist - aR * (1 + c.reach) - dR * (1 + c.reach) - aR * 0.6) / aR);
  const spots = HERO_SPOTS.map(([f, s]) => {
    const ff = Math.min(maxF, f * c.roam), ss = s * c.roam;
    const p = clampToFrame({ x: a.x + u.x * ff * aR + n.x * ss * aR, y: a.y + u.y * ff * aR + n.y * ss * aR }, frame, aR * 1.1);
    return { x: p.x - a.x, y: p.y - a.y };
  });
  const mid = { x: (a.x + d.x) / 2, y: (a.y + d.y) / 2 };
  // The net stands across the line (base along the normal, the panel rising screen-up); kept off the vertical.
  let ang = Math.atan2(n.y, n.x);
  if (ang > Math.PI / 2) ang -= Math.PI; else if (ang < -Math.PI / 2) ang += Math.PI;
  ang = clamp(ang, -0.9, 0.9);
  const net = { at: mid, half: aR * 2.2 * c.netSize, angle: ang, height: aR * 0.8 * c.netSize };
  const land = { x: mid.x + u.x * aR * 0.75, y: mid.y + u.y * aR * 0.75 };
  const face = { x: d.x - u.x * dR * 0.82, y: d.y - u.y * dR * 0.82 };
  const bonk = { x: d.x - u.x * dR * 0.2, y: d.y - u.y * dR * 0.2 };
  // The scoreboard stands beside the net (the umpire's side: the one with more room on screen).
  const side = (p: Pt): number => (frame ? Math.min(p.x - frame.x0, frame.x1 - p.x, p.y - frame.y0, frame.y1 - p.y) : 0);
  const sA = { x: mid.x + n.x * aR * 3.4, y: mid.y + n.y * aR * 3.4 }, sB = { x: mid.x - n.x * aR * 3.4, y: mid.y - n.y * aR * 3.4 };
  const score = clampToFrame(side(sA) >= side(sB) ? sA : sB, frame, aR * 1.4);
  // The GAME! stamp: between the target and the middle of the board, well clear of the target's face.
  // (The stamp is about 4 radii wide and 1.5 tall: the more the line runs sideways, the further out it stands.)
  const gd = dR * (2.3 + 1.9 * Math.abs(u.x));
  const game = clampToFrame({ x: d.x - u.x * gd, y: d.y - u.y * gd }, frame, dR * 2.1);
  return { u, n, dist, spots, net, land, face, bonk, score, game, hit: { x: d.x, y: d.y } };
}

// ─── the pure pose of the striking portrait ────────────────────────────────────────────────────────────────────

export interface PongPose { x: number; y: number; rot: number; scale: number; air: number; squash: number }

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const easeOutBack = (u: number, k = 1.70158): number => { const x = clamp01(u) - 1; return 1 + (k + 1) * x * x * x + k * x * x; };

interface Key { t: number; p: Pt; m0: number; m1: number }

/** The hero's key spots: home, a spot per contact (a contact too soon after the last keeps its spot), then home again. */
export function heroKeys(p: PongPlan, g: PongGeo, c: HeroPongConfig): Key[] {
  const keys: Key[] = [{ t: p.chargeAt, p: { x: 0, y: 0 }, m0: p.chargeAt, m1: p.chargeAt }];
  let spot = 0;
  for (const t of p.contacts) {
    const prev = keys[keys.length - 1]!;
    if (t - prev.t < c.minMoveMs && keys.length > 1) { keys.push({ t, p: prev.p, m0: t, m1: t }); continue; }
    const m0 = prev.t + (keys.length === 1 ? 40 : 70);
    keys.push({ t, p: g.spots[spot++ % g.spots.length]!, m0, m1: Math.max(m0 + 1, t - 24) });
  }
  if (!p.reduced) keys.push({ t: p.homeEnd, p: { x: 0, y: 0 }, m0: p.homeAt, m1: Math.max(p.homeAt + 1, p.homeEnd) });
  return keys;
}

/** The portrait's offset from its slot at `t` (screen px), the shuffle's hop (0..1) and which way it moves. */
export function heroOffset(keys: readonly Key[], t: number): { x: number; y: number; mv: number; dir: number } {
  for (let i = 1; i < keys.length; i++) {
    const a = keys[i - 1]!, b = keys[i]!;
    if (t < b.t || i === keys.length - 1) {
      if (b.m1 <= b.m0 || (a.p.x === b.p.x && a.p.y === b.p.y)) return { x: a.p.x, y: a.p.y, mv: 0, dir: 0 };
      const u = clamp01((t - b.m0) / (b.m1 - b.m0));
      const e = easeInOutSine(u);
      const mv = u > 0 && u < 1 ? Math.sin(u * Math.PI) : 0;
      return { x: lerp(a.p.x, b.p.x, e), y: lerp(a.p.y, b.p.y, e), mv, dir: Math.sign(b.p.x - a.p.x) || 1 };
    }
  }
  return { x: 0, y: 0, mv: 0, dir: 0 };
}

/** The striking portrait's pose at `t`: the shuffle (a hop and a tilt between spots), a squash as it lands. Pure. */
export function pongPose(p: PongPlan, keys: readonly Key[], c: HeroPongConfig, aR: number, t: number): PongPose {
  if (p.reduced) return { x: 0, y: 0, rot: 0, scale: 1, air: 0, squash: 0 };
  const o = heroOffset(keys, t);
  const hop = c.hop * aR * o.mv;
  // A little bob of effort on every hit (squash down, spring back).
  let squash = 0;
  for (const ct of p.contacts) { const age = t - ct; if (age > -40 && age < 260) squash += 0.06 * Math.max(0, spring(age + 40, 5, 70)); }
  return { x: o.x, y: o.y - hop, rot: c.tilt * o.mv * o.dir, scale: 1 + 0.04 * o.mv, air: o.mv, squash: clamp(squash, -0.1, 0.12) };
}

// ─── the paddles' contact points ───────────────────────────────────────────────────────────────────────────────

export interface PongCtx { p: PongPlan; g: PongGeo; keys: readonly Key[]; c: HeroPongConfig; a: Pt; d: Pt; aR: number; dR: number; frame: Frame | null }

export function makePongCtx(p: PongPlan, g: PongGeo, c: HeroPongConfig, a: Pt, d: Pt, aR: number, dR: number, frame: Frame | null): PongCtx {
  return { p, g, keys: heroKeys(p, g, c), c, a, d, aR, dR, frame };
}

/** The hero's centre on the board (no hop) at `t`. */
export function heroGround(x: PongCtx, t: number): Pt { const o = heroOffset(x.keys, t); return { x: x.a.x + o.x, y: x.a.y + o.y }; }

/** The hero's contact point at `t` (on the board; the ball is met `hold` radii above it). */
export function heroContact(x: PongCtx, t: number): Pt {
  const h = heroGround(x, t);
  const v = unit({ x: x.d.x - h.x, y: x.d.y - h.y });
  return { x: h.x + v.x * x.aR * x.c.reach, y: h.y + v.y * x.aR * x.c.reach };
}

/** The target's contact point at `t`: in front of it, facing wherever the hero is. */
export function targetContact(x: PongCtx, t: number): Pt {
  const h = heroGround(x, t);
  const v = unit({ x: h.x - x.d.x, y: h.y - x.d.y });
  return { x: x.d.x + v.x * x.dR * x.c.reach, y: x.d.y + v.y * x.dR * x.c.reach };
}

// ─── the pure ball ─────────────────────────────────────────────────────────────────────────────────────────────

export interface BallState {
  visible: boolean;
  /** Where it is drawn (screen px) and its ground point (the shadow). */
  x: number; y: number; gx: number; gy: number;
  /** Height above the board (px), its size multiplier, opacity, squash and spin. */
  h: number; scale: number; alpha: number; squash: number; rot: number;
  /** Flying fast (leaves a trail); on fire (Tier 4's MEGA SMASH); stuck in the portrait. */
  fast: boolean; fire: number; stuck: boolean;
}

const HIDDEN: BallState = { visible: false, x: 0, y: 0, gx: 0, gy: 0, h: 0, scale: 1, alpha: 0, squash: 0, rot: 0, fast: false, fire: 0, stuck: false };

function at(gx: number, gy: number, h: number, o: Partial<BallState> = {}): BallState {
  return { ...HIDDEN, visible: true, x: gx, y: gy - h, gx, gy, h, alpha: 1, ...o };
}

/** A rally shot's ground point and height at `u` (0..1): up over the net, one bounce at BOUNCE_AT, up to the paddle. */
export function shotAt(from: Pt, to: Pt, h0: number, h1: number, arc: number, u: number): { gx: number; gy: number; h: number } {
  const gx = lerp(from.x, to.x, u), gy = lerp(from.y, to.y, u);
  let h: number;
  if (u < BOUNCE_AT) { const s = u / BOUNCE_AT; h = h0 * (1 - s) + arc * 4 * s * (1 - s); } else { const v = (u - BOUNCE_AT) / (1 - BOUNCE_AT); h = h1 * v + arc * 0.85 * 4 * v * (1 - v); }
  return { gx, gy, h };
}

/** The far end of shot `i` (where it arrives). */
export function shotEnds(x: PongCtx, i: number): { from: Pt; to: Pt; h0: number; h1: number } {
  const s = x.p.shots[i]!;
  const hold = x.c.hold * x.aR;
  if (s.from === 'A') {
    const from = heroContact(x, s.t0);
    if (x.p.kind === 'serve') return { from, to: x.g.bonk, h0: hold, h1: x.dR * 0.25 };
    return { from, to: targetContact(x, s.t1), h0: hold, h1: hold };
  }
  return { from: targetContact(x, s.t0), to: heroContact(x, s.t1), h0: hold, h1: hold };
}

/** Where the smash is struck from (Tier 3: the paddle; Tier 4: high up, where the giant paddle meets the lob). */
export function smashFrom(x: PongCtx): { g: Pt; h: number } {
  const s = x.p.smash;
  if (!s) return { g: x.a, h: 0 };
  return { g: heroContact(x, s.t0), h: x.c.hold * x.aR + (x.p.lob ? smashLiftPx(x) : 0) };
}

/**
 * Tier 4: how far (px) the giant paddle is raised over the usual to meet the lob. Trimmed so the giant paddle's head
 * stays on screen (a striker tucked against the top edge raises it less).
 */
export function smashLiftPx(x: PongCtx): number {
  const want = x.c.smashLift * x.aR;
  if (!x.frame || !x.p.smash) return want;
  const g = heroContact(x, x.p.smash.t0);
  const head = x.aR * x.c.paddleSize * x.c.giantPaddle * 0.5;
  const room = g.y - x.c.hold * x.aR - x.frame.y0 - head - x.aR * 0.15;
  return Math.max(0, Math.min(want, room));
}

/** The ball at sequence time `t`. Pure. */
export function pongBall(x: PongCtx, t: number): BallState {
  const { p, c, aR, dR, g } = x;
  if (p.reduced) return HIDDEN;
  const hold = c.hold * aR;
  const arc = c.arc * aR;
  const spin = t * 0.012;
  // The serve toss.
  if (t >= p.tossAt && t < p.startAt) {
    const u = (t - p.tossAt) / Math.max(1, p.startAt - p.tossAt);
    const hc = heroContact(x, t);
    return at(hc.x, hc.y, hold + c.tossHeight * aR * 4 * u * (1 - u), { rot: spin, alpha: clamp01(u * 6) });
  }
  // The rally.
  for (let i = 0; i < p.shots.length; i++) {
    const s = p.shots[i]!;
    if (t >= s.t0 && t < s.t1) {
      const e = shotEnds(x, i);
      const b = shotAt(e.from, e.to, e.h0, e.h1, arc * (s.t1 - s.t0 < 200 ? 0.75 : 1), (t - s.t0) / (s.t1 - s.t0));
      return at(b.gx, b.gy, b.h, { rot: spin * 2, fast: s.t1 - s.t0 < 260 });
    }
  }
  // Tier 1: it pings off the face and away.
  if (p.kind === 'serve' && t >= p.impactAt && t < p.impactAt + 640) {
    const u = (t - p.impactAt) / 640;
    const gx = g.bonk.x + g.u.x * dR * 1.6 * u + g.n.x * dR * 1.1 * u, gy = g.bonk.y + g.u.y * dR * 1.6 * u + g.n.y * dR * 1.1 * u;
    return at(gx, gy, dR * 0.25 + dR * 2.6 * u - dR * 2.4 * u * u, { rot: spin * 3, alpha: 1 - clamp01((u - 0.55) / 0.45), squash: u < 0.08 ? 0.3 * (1 - u / 0.08) : 0 });
  }
  // Tier 2: the drop shot, the dribble, and resting against the face.
  if (p.drop) {
    const dr = p.drop;
    if (t >= dr.t0 && t < dr.land) {
      const u = (t - dr.t0) / (dr.land - dr.t0);
      const from = heroContact(x, dr.t0);
      return at(lerp(from.x, g.land.x, u), lerp(from.y, g.land.y, u), hold * (1 - u) + c.dropHeight * aR * 4 * u * (1 - u) * (1 - 0.3 * u), { rot: spin * 0.6 });
    }
    if (t >= dr.land && t < dr.t1) {
      const u = (t - dr.land) / (dr.t1 - dr.land);
      let h = 0;
      for (let i = 0; i < DRIBBLE_HOPS.length; i++) {
        const a0 = i ? DRIBBLE_HOPS[i - 1]! : 0, a1 = DRIBBLE_HOPS[i]!;
        if (u < a1) { const v = (u - a0) / (a1 - a0); h = DRIBBLE_AMPS[i]! * c.dropHeight * aR * 0.28 * 4 * v * (1 - v); break; }
      }
      const r = easeOutCubic(u);
      return at(lerp(g.land.x, g.face.x, r), lerp(g.land.y, g.face.y, r), h, { rot: spin * 0.4 });
    }
    if (t >= dr.t1 && t < p.homeEnd) {
      const u = clamp01((t - dr.t1) / 500);
      const back = easeOutCubic(u) * dR * 0.25;
      const fade = 1 - clamp01((t - p.homeAt) / 240);
      return at(g.face.x - g.u.x * back, g.face.y - g.u.y * back, 0, { alpha: fade, squash: u < 0.12 ? 0.25 * (1 - u / 0.12) : 0 });
    }
  }
  // Tier 4: the slow lob from the target, up and down onto the giant paddle.
  if (p.lob && t >= p.lob.t0 && t < p.lob.t1) {
    const u = (t - p.lob.t0) / (p.lob.t1 - p.lob.t0);
    const from = targetContact(x, p.lob.t0);
    const to = smashFrom(x);
    // The lob's peak stays on screen (half way along, at the top of its arc).
    const top = Math.max(Math.max(hold, to.h), Math.min(c.lobHeight * aR, (from.y + to.g.y) / 2 - (x.frame ? x.frame.y0 : -Infinity) - aR * 0.5));
    const ctrl = 2 * top - (hold + to.h) / 2;
    const h = (1 - u) * (1 - u) * hold + 2 * u * (1 - u) * ctrl + u * u * to.h;
    return at(lerp(from.x, to.g.x, u), lerp(from.y, to.g.y, u), h, { rot: spin * 0.3, scale: 1 + 0.6 * Math.sin(Math.PI * clamp01(u * 1.1)) });
  }
  // Tiers 3-4: the smash, straight into the portrait.
  if (p.smash && t >= p.smash.t0 && t < p.smash.t1) {
    const u = (t - p.smash.t0) / (p.smash.t1 - p.smash.t0);
    const from = smashFrom(x);
    const big = p.kind === 'match';
    return at(lerp(from.g.x, g.hit.x, u), lerp(from.g.y, g.hit.y, u), lerp(from.h, 0, u), { rot: spin * 4, fast: true, fire: big ? 1 : 0, scale: big ? 1.45 : 1.1, squash: 0.25 });
  }
  // Stuck in the portrait, then it pops out and away.
  if (p.popAt !== null && t >= p.impactAt && t < p.popAt + c.popMs) {
    const big = p.kind === 'match';
    if (t < p.popAt) {
      const age = t - p.impactAt;
      return at(g.hit.x, g.hit.y, 0, { stuck: true, scale: (big ? 1.25 : 1) * (0.92 + 0.08 * Math.cos(age / 60)), squash: 0.22 * Math.max(0, spring(age, 6, 160)) + 0.06 });
    }
    const u = (t - p.popAt) / c.popMs;
    const gx = g.hit.x + g.u.x * dR * 1.4 * u + g.n.x * dR * 1.2 * u, gy = g.hit.y + g.u.y * dR * 1.4 * u + g.n.y * dR * 1.2 * u;
    return at(gx, gy, dR * 2.4 * u - dR * 2.2 * u * u, { rot: spin * 3, scale: big ? 1.25 : 1, alpha: 1 - clamp01((u - 0.55) / 0.45) });
  }
  return HIDDEN;
}

// ─── the paddles (pure) ────────────────────────────────────────────────────────────────────────────────────────

export interface PaddleState { visible: boolean; x: number; y: number; rot: number; scale: number; alpha: number }
const NO_PADDLE: PaddleState = { visible: false, x: 0, y: 0, rot: 0, scale: 1, alpha: 0 };

/**
 * A paddle's swing (radians off its aim) around one hit at `hit`: the wind-up, the stroke THROUGH the ball (0 = the head
 * exactly on the contact point at the hit), the follow-through, and back to rest.
 */
export function swingAt(t: number, hit: number, rest: number, back: number, through: number): number {
  const age = t - hit;
  if (age < -170 || age > 330) return rest;
  if (age < -60) return lerp(rest, back, easeInOutSine((age + 170) / 110));
  if (age < 0) { const u = (age + 60) / 60; return lerp(back, 0, u * u); }
  if (age < 90) return lerp(0, through, easeOutCubic(age / 90));
  return lerp(through, rest, easeInOutSine((age - 90) / 240));
}

const REST = -0.4, BACK = -0.95, THROUGH = 0.6;

/** The hero's paddle: in hand from the toss to home; its head swings through every hit; Tier 4's grows huge for the MEGA SMASH. */
export function heroPaddle(x: PongCtx, pose: PongPose, t: number): PaddleState {
  const { p, c, aR, a } = x;
  if (p.reduced || t < p.chargeAt) return NO_PADDLE;
  const appear = easeOutBack(clamp01((t - p.chargeAt) / 200));
  const gone = clamp01((t - p.homeAt - 80) / 260);
  if (appear <= 0 || gone >= 1) return NO_PADDLE;
  const centre = { x: a.x + pose.x, y: a.y + pose.y };
  const aim = unit({ x: x.d.x - centre.x, y: x.d.y - centre.y });
  // The swing: the nearest hit wins.
  let sw = REST;
  let best = Infinity;
  for (const ct of [p.startAt, ...p.contacts]) {
    const dd = Math.abs(t - ct);
    if (dd < best) { best = dd; sw = swingAt(t, ct, REST, BACK, THROUGH); }
  }
  // Tier 2's drop shot is a soft tap (a small swing).
  if (p.drop && Math.abs(t - p.drop.t0) < 320) sw = swingAt(t, p.drop.t0, REST, -0.6, 0.15);
  const reach = c.reach * aR;
  let scale = appear * (1 - gone), lift = c.hold * aR;
  // Tier 4: raised and growing through the lob; the MEGA SMASH swings it down hard; it shrinks back after.
  if (p.lob && p.smash) {
    const g0 = growAt(p)!;
    const w = easeOutCubic(clamp01((t - g0) / Math.max(1, p.smash.t0 - g0)));
    const back = clamp01((t - p.impactAt - 120) / 320);
    const big = w * (1 - easeInOutSine(back));
    scale *= 1 + (c.giantPaddle - 1) * big;
    lift += smashLiftPx(x) * big;
    if (t >= g0 - 100 && t < p.impactAt + 440) {
      const s = p.smash.t0;
      // Raised right back (UP the screen) through the lob, then the stroke: through the ball (0) on the smash and a big
      // follow-through DOWN the screen (so a striker near the top edge never swings the giant head off screen).
      const sd = Math.cos(Math.atan2(aim.y, aim.x)) >= 0 ? 1 : -1;
      const raised = -1.35 * sd, through = 1.0 * sd;
      if (t < s - 110) sw = lerp(REST, raised, easeInOutSine(clamp01((t - g0) / Math.max(1, s - 110 - g0))));
      else if (t < s) { const u = (t - s + 110) / 110; sw = lerp(raised, 0, u * u); }
      else if (t < s + 90) sw = lerp(0, through, easeOutCubic((t - s) / 90));
      else sw = lerp(through, REST, easeInOutSine(clamp01((t - s - 90) / 360)));
    }
  }
  const ang = Math.atan2(aim.y, aim.x) + sw;
  const hx = centre.x + Math.cos(ang) * reach, hy = centre.y + Math.sin(ang) * reach - lift;
  // The handle points back at the portrait.
  const rot = Math.atan2(centre.y - hy, centre.x - hx) - Math.PI / 2;
  return { visible: true, x: hx, y: hy, rot, scale, alpha: 1 };
}

/** The target's paddle (Tiers 2-4): pops up with the net, returns, lunges and misses (Tier 2), swings late (Tier 3). Hidden on Tier 4's impact (it snaps). */
export function targetPaddle(x: PongCtx, t: number): PaddleState {
  const { p, c, dR, d } = x;
  if (p.reduced || p.netAt === null || t < p.netAt + 60) return NO_PADDLE;
  if (p.kind === 'match' && t >= p.impactAt) return NO_PADDLE;
  const appear = easeOutBack(clamp01((t - p.netAt - 60) / 220));
  const gone = clamp01((t - p.homeAt) / 260);
  if (gone >= 1) return NO_PADDLE;
  const h = heroGround(x, t);
  const aim = unit({ x: h.x - d.x, y: h.y - d.y });
  let sw = -REST;
  let best = Infinity;
  const hits = [...p.shots.filter((s) => s.from === 'T').map((s) => s.t0), ...(p.lob ? [p.lob.t0] : [])];
  for (const ht of hits) { const dd = Math.abs(t - ht); if (dd < best) { best = dd; sw = swingAt(t, ht, -REST, -BACK, -THROUGH); } }
  let ox = 0, oy = 0;
  if (p.smash && p.kind === 'smash' && t > p.smash.t0) {
    // Too late: it swings through after the ball has gone by.
    sw = swingAt(t, p.smash.t0 + 160, -REST, -BACK, -THROUGH);
  }
  if (p.drop) {
    // THE LUNGE: out toward the drop shot's landing, a dive of the head, and a miss beside the ball.
    const go = easeInOutSine(clamp01((t - (p.drop.land - 150)) / 330));
    const back = clamp01((t - p.drop.t1 - 120) / 380);
    const k = go * (1 - back);
    const tgt = { x: x.g.land.x + x.g.n.x * dR * 0.7 - x.g.u.x * dR * 0.35, y: x.g.land.y + x.g.n.y * dR * 0.7 - x.g.u.y * dR * 0.35 };
    const rest = { x: d.x + aim.x * c.reach * dR, y: d.y + aim.y * c.reach * dR };
    ox = (tgt.x - rest.x) * k; oy = (tgt.y - rest.y) * k;
    sw += 0.9 * k + 0.8 * clamp01((t - p.drop.land - 60) / 160) * (1 - back);
  }
  const ang = Math.atan2(aim.y, aim.x) + sw;
  const hx = d.x + Math.cos(ang) * c.reach * dR + ox, hy = d.y + Math.sin(ang) * c.reach * dR - c.hold * x.aR + oy;
  const rot = Math.atan2(d.y - hy, d.x - hx) - Math.PI / 2;
  return { visible: true, x: hx, y: hy, rot, scale: appear * (1 - gone), alpha: 1 };
}

// ─── the net and the scoreboard (pure) ─────────────────────────────────────────────────────────────────────────

/** The net's rise (0..1 with an overshoot) and opacity. */
export function netAt(p: PongPlan, t: number): { rise: number; alpha: number } {
  if (p.reduced || p.netAt === null || t < p.netAt) return { rise: 0, alpha: 0 };
  const rise = easeOutBack(clamp01((t - p.netAt) / 240), 2.4);
  const out = clamp01((t - p.homeAt) / 280);
  return { rise: rise * (1 - out), alpha: 1 - out };
}

/** Tier 4's scoreboard: pops in, the striker's 10 flips to 11 on the impact (a squash, the swap, a bump). */
export function scoreAt(p: PongPlan, t: number): { alpha: number; scale: number; eleven: boolean; flip: number; bump: number } {
  if (p.reduced || p.kind !== 'match' || t < p.chargeAt + 120) return { alpha: 0, scale: 0, eleven: false, flip: 1, bump: 1 };
  const inK = easeOutBack(clamp01((t - p.chargeAt - 120) / 240));
  const out = clamp01((t - p.homeAt) / 300);
  const age = t - p.impactAt;
  // The flip: the old number folds shut over 70 ms, the new one opens over 90 ms.
  const flip = age < 0 ? 1 : age < 70 ? 1 - age / 70 : age < 160 ? (age - 70) / 90 : 1;
  const bump = age >= 70 && age < 400 ? 1 + 0.55 * (1 - easeOutCubic((age - 70) / 330)) : 1;
  return { alpha: inK > 0 ? 1 - out : 0, scale: Math.max(0, inK) * (1 - 0.3 * out), eleven: age >= 70, flip, bump };
}

/** Tier 4's GAME! stamp: slams down from big, settles, fades with the home. */
export function gameStampAt(p: PongPlan, t: number): { alpha: number; scale: number } {
  if (p.reduced || p.gameAt === null || t < p.gameAt) return { alpha: 0, scale: 0 };
  const u = clamp01((t - p.gameAt) / 180);
  return { alpha: clamp01(u * 2.5) * (1 - clamp01((t - p.homeAt) / 300)), scale: lerp(2.6, 1, easeOutCubic(u)) * (u >= 1 ? 1 + 0.06 * Math.max(0, spring(t - p.gameAt - 180, 7, 90)) : 1) };
}

// ─── the camera (pure) ─────────────────────────────────────────────────────────────────────────────────────────

/** When the camera starts its push in on the target (Tier 4: with the lob). */
export function pushFrom(p: PongPlan): number {
  if (p.lob) return p.lob.t0;
  if (p.drop) return p.drop.t0;
  return Math.max(p.chargeAt, p.impactAt - 420);
}

/** The camera: it pushes in on the target toward the impact, punches and shakes on it along the blow, Tier 4 rumbles. Pure. */
export function pongCameraAt(p: PongPlan, c: HeroPongConfig, t: number, dir: Pt): { zoom: number; x: number; y: number } {
  if (p.reduced) return { zoom: 1, x: 0, y: 0 };
  const inFrom = pushFrom(p);
  const push = t < inFrom ? 0 : t < p.impactAt ? easeInOutSine((t - inFrom) / Math.max(1, p.impactAt - inFrom)) : 1 - easeInOutSine((t - p.impactAt) / Math.max(1, c.zoomOutMs));
  let z = p.zoom * clamp01(push);
  let x = 0, y = 0;
  const tau = Math.max(1, c.shakeMs / 4);
  if (t >= p.impactAt) {
    const age = t - p.impactAt;
    z += p.punch * Math.exp(-age / tau);
    const s = spring(age, 15, tau) * p.shakePx;
    x += dir.x * s; y += dir.y * s;
    if (p.kind === 'match') {
      const r = p.shakePx * 0.45 * Math.exp(-age / (tau * 2.2));
      x += Math.sin(age * 0.137) * r; y += Math.cos(age * 0.101) * r;
    }
  }
  return { zoom: 1 + z, x, y };
}

/** The way the blow drives (the last shot's way into the target). Pure. */
export function blowDirOf(x: PongCtx): Pt {
  const { p, g } = x;
  if (p.smash) { const f = smashFrom(x).g; return unit({ x: g.hit.x - f.x, y: g.hit.y - f.y }); }
  if (p.drop) return unit({ x: g.face.x - g.land.x, y: g.face.y - g.land.y });
  if (p.shots.length) { const e = shotEnds(x, p.shots.length - 1); return unit({ x: e.to.x - e.from.x, y: e.to.y - e.from.y }); }
  return g.u;
}
