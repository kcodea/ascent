import type { CombatEvent } from '@game/core';

/** What comes after a Rise's death. It only picks the picture (`riseFx.ts`), never what happens or when. */
export interface RiseAhead { /** The body comes back. A full board can leave it no place. */ returns: boolean; /** A minion appears on its side of the board first. */ summons: boolean; /** A Rebirth: the Attack and Health it comes back with. */ back?: { attack: number; health: number } }

/** PURE: read the finished fight's log on from the death at `at`, to that body's return, its next death, or the end. */
export function riseAhead(events: readonly CombatEvent[], at: number): RiseAhead {
  const died = events[at];
  let summons = false;
  if (died?.type !== 'death') return { returns: true, summons };
  for (let i = at + 1; i < events.length; i++) {
    const e = events[i]!;
    if (e.type === 'reborn' && e.target === died.target) return { returns: true, summons, ...(e.rebirth ? { back: { attack: e.attack, health: e.hp } } : {}) };
    if (e.type === 'death' && e.target === died.target) break;
    if (e.type === 'summon' && e.side === died.side) summons = true;
  }
  return { returns: false, summons };
}
