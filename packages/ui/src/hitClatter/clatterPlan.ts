import type { CombatEvent } from '@game/core';
import { clatterSeed, type ClatterInput } from './clatterPose';
import { getHitClatterConfig, hitStrength, hitTier, type HitTier } from './hitClatterConfig';

/**
 * WHO CLATTERS (R-HIT-CLATTER-01): one replay moment's events and the slots on screen, turned into the struck cards and
 * the aftershock. Pure: no DOM, no timers. With `melee` (the swing this moment resolves), the moment's size comes from
 * what the ATTACKER dealt, never from the counter-blow it took.
 */
export interface SlotRect { uid: string; side: 'player' | 'enemy'; index: number; /** Screen px. */ cx: number; cy: number; w: number }
export interface ClatterHit { uid: string; delayMs: number; input: ClatterInput }
export interface ClatterPlan {
  hits: ClatterHit[];
  aftershock: ClatterHit[];
  /** The strongest damage hit's tier and place; null when nothing took damage. */
  tier: HitTier | null;
  centre: { x: number; y: number } | null;
  /** The card that took that strongest hit. */
  topUid: string | null;
}

/** With no source on screen a blow reads as coming straight down on the card. */
const DOWN = { x: 0, y: 1 } as const;

function push(from: SlotRect | undefined, to: SlotRect): { x: number; y: number } {
  if (!from) return { ...DOWN };
  const x = to.cx - from.cx;
  const y = to.cy - from.cy;
  const d = Math.hypot(x, y);
  return d < 1 ? { ...DOWN } : { x: x / d, y: y / d };
}

export function planClatter(
  events: readonly CombatEvent[], start: number, end: number, slots: readonly SlotRect[],
  melee?: { attacker: string; lever: { x: number; y: number } },
): ClatterPlan {
  const c = getHitClatterConfig();
  const at = new Map(slots.map((s) => [s.uid, s] as const));
  const struck = new Map<string, { amount: number; index: number; source: string | undefined }>();
  const dying = new Set<string>();
  for (let i = start; i < end; i++) {
    const e = events[i];
    if (e?.type === 'death') dying.add(e.target);
    if (e?.type !== 'dmg' || e.amount <= 0 || !at.has(e.target)) continue;
    const prev = struck.get(e.target);
    if (!prev || e.amount > prev.amount) struck.set(e.target, { amount: e.amount, index: i, source: e.source });
  }
  const none = { x: 0, y: 0 };
  const hits: ClatterHit[] = [];
  let top: { uid: string; amount: number; index: number } | null = null;
  for (const [uid, h] of struck) {
    const slot = at.get(uid)!;
    hits.push({
      uid, delayMs: 0,
      input: {
        // The attacker's own reaction to the counter-blow is turned down: the swing is as big as the ATTACKER hits.
        strength: hitStrength(h.amount) * (melee?.attacker === uid ? c.counterShare : 1),
        dir: push(h.source === undefined ? undefined : at.get(h.source), slot),
        lever: melee?.attacker === uid ? { ...melee.lever } : { ...none },
        seed: clatterSeed(uid, h.index),
      },
    });
    // A SWING IS AS BIG AS THE ATTACKER HITS (owner 2026-11-30): a 10 Attack unit swinging into a 5,000 Attack unit is a
    // small hit, so the counter-blow it takes never sets the moment's size, aftershock, shake or sounds.
    if (melee?.attacker === uid) continue;
    if (!top || h.amount > top.amount) top = { uid, amount: h.amount, index: h.index };
  }
  for (let i = start; i < end; i++) {
    const e = events[i];
    if ((e?.type !== 'shield' && e?.type !== 'wardDowngrade') || struck.has(e.target) || !at.has(e.target)) continue;
    if (hits.some((h) => h.uid === e.target)) continue;
    hits.push({ uid: e.target, delayMs: 0, input: { strength: c.blockedStrength, dir: { ...DOWN }, lever: { ...none }, seed: clatterSeed(e.target, i) } });
  }
  if (!top) return { hits, aftershock: [], tier: null, centre: null, topUid: null };

  const tier = hitTier(top.amount);
  const src = at.get(top.uid)!;
  const strength = hitStrength(top.amount);
  const aftershock: ClatterHit[] = [];
  if (tier === 'large' || tier === 'massive') {
    const hitUids = new Set(hits.map((h) => h.uid));
    for (const s of slots) {
      if (hitUids.has(s.uid) || dying.has(s.uid)) continue;
      const widths = Math.hypot(s.cx - src.cx, s.cy - src.cy) / src.w;
      let share = 0;
      if (tier === 'large') share = s.side === src.side && Math.abs(s.index - src.index) === 1 ? c.adjacentShare : 0;
      else if (c.waveReach > 0) share = c.waveShare * Math.max(0, 1 - widths / c.waveReach);
      if (share <= 0) continue;
      aftershock.push({
        uid: s.uid, delayMs: c.waveDelayMs * widths,
        input: { strength: strength * share, dir: push(src, s), lever: { ...none }, seed: clatterSeed(s.uid, top.index) },
      });
    }
  }
  return { hits, aftershock, tier, centre: { x: src.cx, y: src.cy }, topUid: top.uid };
}

/**
 * What the `attack` at `attackIndex` landed on its defender: 0 when a Ward or an immunity took it. Stops at that
 * attacker's next swing (a Flurry's two blows each read their own), and looks past another unit's attack in between
 * (a body its Rally summoned striking first).
 */
export function hitDamageOf(events: readonly CombatEvent[], attackIndex: number): number {
  const a = events[attackIndex];
  if (a?.type !== 'attack') return 0;
  for (let i = attackIndex + 1; i < events.length; i++) {
    const e = events[i]!;
    if (e.type === 'attack' && e.attacker === a.attacker) return 0;
    if (e.type === 'dmg' && e.target === a.defender && e.source === a.attacker) return e.amount;
  }
  return 0;
}
