/**
 * GALLOWS' AXE THROW (R-GALLOWS-AXE-01): its times, and who it is thrown at. Nothing is drawn here, and nothing is decided: the
 * fight's own events say who the Rally hit and whose Ward took it.
 */
import type { CombatEvent } from '@game/core';

export const GALLOWS_ID = 's6_u_gallows';
const RALLY = 'factory:rallyDamageRandomEnemy:onAttack';

/** Every time in it, in ms at 1x. `hit` is the contact of his own swing: the rest is counted from there, so a Rally or a wind-up buff
 *  that holds the swing holds the axe too. */
export const AXE = {
  /** The axe comes up out of the painting, and is drawn right back. */ draw: 30, drawn: 230,
  /** He lets go (a second axe leaves `second` sooner). */ throwAt: 300, second: 34,
  /** Both blows land. */ hit: 550,
  /** It starts to go up in smoke, and is gone. */ smoke: 880, gone: 1090,
  end: 1500,
} as const;

/** One thrown axe. `ward`: a Ward took it, so it does not stick. */
export interface AxeHit { uid: string; ward: boolean }

/** Whether this event is the Rally's own damage (or what that damage did), as the engine logged it. */
export const isAxeEvent = (e: CombatEvent | undefined): boolean =>
  !!e && e.srcCard === GALLOWS_ID && e.key === RALLY && (e.type === 'dmg' || e.type === 'shield' || e.type === 'wardDowngrade' || e.type === 'death');

/** The axe and his own swing are ONE blow: the strike at `i`, of the attack at `from`, lands on the axe's beat when nothing but the axe
 *  lies between them. Anything else the axe set off (an Echo's summon) keeps the two apart. */
export function strikeJoinsAxe(events: readonly CombatEvent[], from: number, i: number): boolean {
  if (i <= from + 1) return false;
  for (let k = from + 1; k < i; k++) if (!isAxeEvent(events[k])) return false;
  return true;
}

/** Everyone the axes of the attack at `at` are thrown at, first to last. */
export function axeHits(events: readonly CombatEvent[], at: number): AxeHit[] {
  const out = new Map<string, AxeHit>();
  for (let i = at + 1; isAxeEvent(events[i]); i++) {
    const e = events[i]!;
    if (e.type === 'dmg') out.set(e.target, { uid: e.target, ward: false });
    else if ((e.type === 'shield' || e.type === 'wardDowngrade') && !out.has(e.target)) out.set(e.target, { uid: e.target, ward: true });
  }
  return [...out.values()];
}

/** A Rally of his that something ELSE set off (Rallying at Start of Combat, a rune, an Echo): there is no swing to ride. The engine logs a
 *  `Rally` line of his and then the damage, which opens the moment `m`. Null: this moment is not one. */
export function freeAxes(events: readonly CombatEvent[], m: { start: number }): { thrower: string; hits: AxeHit[] } | null {
  const line = events[m.start - 1];
  if (!isAxeEvent(events[m.start]) || line?.type !== 'sc' || line.text !== 'Rally') return null;
  const hits = axeHits(events, m.start - 1);
  return hits.length ? { thrower: line.source, hits } : null;
}

/** On a minion that takes both. */
const BOTH = 0.34;
/** How far (in card heights) a damage number stands off the middle of its card, so an axe's number and the swing's never cover each
 *  other: the axe's is lower, and on a minion that takes both, the swing's is higher. */
export function axeNumberShift(events: readonly CombatEvent[], i: number): number {
  const e = events[i];
  if (e?.type !== 'dmg') return 0;
  const axe = isAxeEvent(e);
  const twin = (k: number): boolean => { const o = events[k]; return o?.type === 'dmg' && o.target === e.target && isAxeEvent(o) !== axe && (axe ? typeof o.source === 'string' : true); };
  if (axe) {
    for (let k = i + 1; k < events.length && (isAxeEvent(events[k]) || events[k]!.type === 'dmg'); k++) if (twin(k)) return BOTH;
    return 0.2;
  }
  for (let k = i - 1; k >= 0 && events[k]!.type !== 'attack' && (isAxeEvent(events[k]) || events[k]!.type === 'dmg'); k--) if (twin(k)) return -BOTH;
  return 0;
}
