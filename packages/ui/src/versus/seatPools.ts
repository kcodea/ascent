import { duosMateOf, versusDuosStartingVitals, versusStartingVitals, type VersusGroupSeat } from '@game/sim';
import type { VersusState } from './versusStore';

/** A seat's Health and Armor in the running match (R-VERSUS-HEALTH-01): the 1v1 row, or the group table's seat (Duos: its
 *  team's pool); before round 1 commits, its hero's start. Null for a seat that is not in the match. */
export function seatPools(match: VersusState['match'], side: VersusGroupSeat): { health: number; armor: number } | null {
  if (!match) return null;
  if (match.group) {
    const raw = match.group.raw;
    const row = raw.seats.find((x) => x.seat === side);
    if (!row) return null;
    const start = raw.options?.mode === 'duos'
      ? versusDuosStartingVitals(row.hero, raw.seats.find((x) => x.seat === duosMateOf(side))?.hero, raw.options)
      : versusStartingVitals(row.hero, raw.options);
    return { health: row.health ?? start.health, armor: row.armor ?? start.armor };
  }
  if (side !== 'p1' && side !== 'p2') return null;
  const start = versusStartingVitals(side === 'p1' ? match.p1_hero : match.p2_hero, match.options);
  return {
    health: (side === 'p1' ? match.p1_health : match.p2_health) ?? start.health,
    armor: (side === 'p1' ? match.p1_armor : match.p2_armor) ?? start.armor,
  };
}
