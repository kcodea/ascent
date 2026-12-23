/**
 * WHO EXECUTE KILLED, and who did it (R-FX-EXECUTE-THROUGH-01). The log says only that a minion was executed (`poison`, its target).
 * Its killer is whoever dealt the damage just before it.
 */
import type { CombatEvent } from '@game/core';

export interface ExecuteKill {
  /** The `poison` event's own index: played at the hit, so the beat that carries it does not play it again. */
  i: number;
  victim: string;
  /** Null when the log does not say (the look then plays with no direction of its own). */
  wearer: string | null;
  /** It comes straight back (Rise, Rebirth): that has an ending of its own, so this one does not take the card apart. */
  returns: boolean;
}

export function executeKillsIn(events: readonly CombatEvent[], start: number, end: number): ExecuteKill[] {
  const out: ExecuteKill[] = [];
  for (let i = start; i < end; i++) {
    const e = events[i];
    if (e?.type !== 'poison') continue;
    const victim = e.target;
    let wearer: string | null = null;
    for (let k = i - 1; k >= 0 && i - k < 40; k--) {
      const d = events[k];
      if (d?.type === 'dmg' && d.target === victim) { wearer = d.source ?? null; break; }
      if (d?.type === 'attack') { wearer = d.defender === victim ? d.attacker : d.attacker === victim ? d.defender : null; break; }
    }
    const spent = events[i + 1];
    wearer ??= spent?.type === 'venomLost' ? spent.target : null;
    let returns = false;
    for (let k = i + 1; k < events.length; k++) {
      const d = events[k];
      if (d?.type === 'death' && d.target === victim) { returns = d.rise === true; break; }
    }
    out.push({ i, victim, wearer, returns });
  }
  return out;
}
