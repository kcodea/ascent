/**
 * SUNMANE'S SOLAR WAVE, the plan (R-FX-SUNMANE-WAVE-01, owner 2026-12-18: *"Yea the solar wave one is good. Build it"*,
 * the round 5 "Solar Wave, clean" concept, green with a gold core).
 *
 * The spreading Rally (Sunmane, every Beast it grafted, Rune of the Sunpony) no longer holds the wind-up while a ribbon
 * flies to each Beast. The attack STARTS first; at the top of the wind-up a soft sun forms on the attacker's arc (or on
 * the rune's socket) and one clean ring of daylight rolls out at 3 px a ms. Each Beast lights as the ring reaches it:
 * its number goes up, its arc draws on, a thin ring and a soft wash of light, and an "x2" tag. The strike connects once
 * the first Beast has lit (and, for the rune, once the attacker's own +1 is in), and the spread finishes after the hit.
 *
 * Everything here is PURE: which waves a swing carries (read off the engine's `rallyStack` stamp, so a log from before
 * 2026-12-18 has none and plays as it always did), and the concept's timing in CONCEPT PIXELS (a 190 px minion frame;
 * `waveFx.ts` scales to the real one). Time 0 is the Rally: the concept's `R`.
 */
import type { CombatEvent } from '@game/core';
import type { Moment } from '../choreo/compile';

/** The rune's combat flag (`rune_sunpony`'s `combatFlag` reward). Its `questTrigger` opens a rune wave. */
export const SUNPONY_FLAG = 'runeSunpony';
/** The rune's id: where its socket is on screen (`[data-source-id]`). */
export const SUNPONY_RUNE_ID = 'rune_sunpony';

/** The concept's beats (ms at 1x) and distances (concept px). */
export const WAVE = {
  /** The sun forms on the arc from -40 to here, then bursts and the wave leaves (the concept's `W2_GO`). */
  go: 140,
  /** The wave's speed, px a ms (`W2_V`). */
  v: 3,
  /** The wave starts this far out (its radius at `go`) and a Beast lights when the ring is this close to its arc. */
  near: 40,
  /** The sun starts forming this long BEFORE the Rally. */
  sunLead: 40,
  /** The carrier's arc flare rises this long before the Rally (`sst(-80, 0)`). The play starts here. */
  lead: 80,
  /** After a carrier's own wave, the rune's wave leaves this long after the carrier's last Beast lit. */
  runeGap: 110,
  /** The strike connects no sooner than this after the first Beast lit. */
  firstLit: 150,
  /** …and no sooner than this after the attacker's OWN gain (the rune gives the attacker +1 too). */
  selfLit: 90,
  /** The Rally goes off this long after the top of the wind-up (the concept's `PULL + 10`). */
  afterWindup: 10,
  /** How long a Beast's light lasts (`daylight`), its ring (`recvRing`) and its card flash (`softFlash`). */
  light: 360,
  ring: 300,
  flash: 420,
  /** The launch glint (`launchGlint`). */
  glint: 260,
} as const;

/**
 * When the wave's play starts, ms into the attacker's wind-up: the Rally goes off 120 ms in (the concept's pull-back,
 * 110 ms, then the Rally), and the play starts `WAVE.lead` before it, as the carrier's arc begins to flare.
 */
export const SUN_LAUNCH_AT_MS = 120 - WAVE.lead;

/** One Beast a wave reaches. */
export interface WaveTarget {
  uid: string;
  /** How many times it now carries the Rally (the "x2"). */
  stack: number;
  /** What it was given. */
  attack: number;
}
/** One spreading Rally inside a swing: the carrier's own, or the rune's. */
export interface SpreadWave {
  /** The attacking body (a rune wave's buffs are stamped with it too). */
  source: string;
  fromRune: boolean;
  targets: WaveTarget[];
  /** The rune's `questTrigger` event index, for a rune wave (its badge bounce is held for the launch). */
  triggerIdx?: number;
}

/**
 * The spreading Rally's waves in an attack moment, in log order. A wave is the run of `rallyStack` buffs one
 * `rallySpreadTribeBuff` call made: a new one starts at the rune's trigger, at a change of source, or when a Beast
 * already reached comes round again (a Rally that fired twice). Other buffs in between (a watcher answering the gain)
 * belong to no wave and keep their own presentation.
 */
export function solarWavesIn(moment: Pick<Moment, 'start' | 'end'>, events: readonly CombatEvent[]): SpreadWave[] {
  const out: SpreadWave[] = [];
  let cur: SpreadWave | null = null;
  let rune: number | null = null;
  for (let i = moment.start; i < moment.end; i++) {
    const e = events[i];
    if (!e) continue;
    if (e.type === 'questTrigger' && e.flag === SUNPONY_FLAG) { rune = i; cur = null; continue; }
    if (e.type !== 'buff' || e.rallyStack === undefined) continue;
    if (!cur || rune !== null || cur.source !== e.source || cur.targets.some((t) => t.uid === e.target)) {
      cur = { source: e.source, fromRune: rune !== null, targets: [], ...(rune !== null ? { triggerIdx: rune } : {}) };
      out.push(cur);
      rune = null;
    }
    cur.targets.push({ uid: e.target, stack: e.rallyStack, attack: e.attack });
  }
  return out;
}

/** The event indices of every `rallyStack` buff in a moment: the buffs the wave delivers, so the stock ribbon skips them. */
export function waveBuffIndices(moment: Pick<Moment, 'start' | 'end'>, events: readonly CombatEvent[]): Set<number> {
  const out = new Set<number>();
  for (let i = moment.start; i < moment.end; i++) {
    const e = events[i];
    if (e?.type === 'buff' && e.rallyStack !== undefined) out.add(i);
  }
  return out;
}

/** Is `e` a buff the Solar Wave delivers? */
export const isWaveBuff = (e: CombatEvent | undefined): boolean => e?.type === 'buff' && e.rallyStack !== undefined;

export interface Pt { x: number; y: number }
/** When the ring reaches an arc at `apex`, from the wave's start (the concept's `WC.hit`). */
export function hitAt(src: Pt, apex: Pt): number {
  return WAVE.go + Math.max(0, Math.hypot(apex.x - src.x, apex.y - src.y) - WAVE.near) / WAVE.v;
}

/** One wave placed on the board, in concept px. `apexes[i]` is null when that Beast was not on screen. */
export interface WaveGeometry { src: Pt; apexes: readonly (Pt | null)[] }
export interface SwingPlan {
  /** Each wave's start, ms after the Rally. */
  starts: number[];
  /** Each wave's landings, ms after the Rally (absolute), per target. */
  hits: number[][];
  /** The strike connects no sooner than this, ms after the Rally. */
  gate: number;
  /** When the last Beast lights, ms after the Rally. */
  last: number;
}
/**
 * The swing's waves in a row (a carrier's own Rally, then the rune's `runeGap` after its last Beast lit) and the strike
 * gate: the first Beast lit + 150, and the attacker's own gain + 90 (the concept's `contact`).
 */
export function planSwing(waves: readonly SpreadWave[], geo: readonly WaveGeometry[], attacker: string): SwingPlan {
  const starts: number[] = [];
  const hits: number[][] = [];
  let at = 0;
  let gate = 0;
  let last = 0;
  waves.forEach((w, k) => {
    const g = geo[k];
    const local = w.targets.map((_, i) => {
      const a = g?.apexes[i];
      return g && a ? hitAt(g.src, a) : WAVE.go + 60;
    });
    starts.push(at);
    const abs = local.map((h) => at + h);
    hits.push(abs);
    if (k === 0 && abs.length) gate = Math.max(gate, Math.min(...abs) + WAVE.firstLit);
    w.targets.forEach((t, i) => { if (t.uid === attacker) gate = Math.max(gate, abs[i]! + WAVE.selfLit); });
    const end = abs.length ? Math.max(...abs) : at + WAVE.go;
    last = Math.max(last, end);
    at = end + WAVE.runeGap;
  });
  return { starts, hits, gate, last };
}

/**
 * How long the wind-up holds at its top before the strike drives (ms at 1x): the Rally goes off `afterWindup` after the
 * top, and the strike (`strikeMs` long) must connect no sooner than the gate.
 */
export function windupHoldMs(plan: SwingPlan, strikeMs: number): number {
  return Math.max(0, Math.round(WAVE.afterWindup + plan.gate - strikeMs));
}

/** The arc's weight by what it carries: +1 to +3, +4 to +8, +9 and up (`arcLv`). */
export const arcLevel = (carried: number): 0 | 1 | 2 => (carried <= 3 ? 0 : carried <= 8 ? 1 : 2);

/** One sound of a wave, ms after its start. `gain` and `rate` are the concept's. */
export interface WaveCue { at: number; clip: 'vo' | 'whoosh' | 'punch'; gain: number; rate: number }
/** `fall(base, i, k, lo)`: each repeat a little quieter, never below `lo` of the first. */
const fall = (base: number, i: number, k = 0.8, lo = 0.45): number => base * Math.max(lo, k ** i);
/**
 * The round 5 mix (the R1 "Sun Steed Leap" sound without its big ending): Sunmane's call on the launch (softer and a
 * touch higher from a carrier or the rune), a soft whoosh as the wave leaves, and a punch as each Beast lights, one
 * step higher each time and a little quieter, the last only slightly brighter. `hits` are from the wave's start.
 */
export function waveCues(hits: readonly number[], carrier: boolean): WaveCue[] {
  const out: WaveCue[] = [
    { at: 0, clip: 'vo', gain: carrier ? 0.38 : 0.6, rate: carrier ? 1.08 : 1 },
    { at: WAVE.go, clip: 'whoosh', gain: 0.28, rate: 1.1 },
  ];
  const h = [...hits].sort((a, b) => a - b);
  h.forEach((x, i) => {
    const last = i === h.length - 1;
    out.push({ at: x, clip: 'punch', gain: fall(0.46, i, 0.88) * (last ? 1.12 : 1), rate: 1 + 0.07 * i + (last ? 0.05 : 0) });
  });
  return out;
}
