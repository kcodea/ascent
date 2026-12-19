import { ROSSLER_CHARMING, ROSSLER_HANDSOME, type RosslerFace } from '@game/sim';

/**
 * ROSSLER's power badges, LIVE (owner 2026-12-03: "the rossler heal needs an avenge counter when it is selected", then
 * "make sure the 2 left counts work correctly in real time"). One pure read for the panel, a spectator's panel and a
 * replay, fed by the fight's per-beat fold of the event log (`combatQuestDelta`: friendly deaths so far and Handsome's
 * `rosslerHandsome` flags so far, the same channel every Avenge power's live counter reads). Undefined live values =
 * outside a fight (the Shop): the starting state.
 *   pill    the small pill: Handsome's fires left this combat ("2 left" → "1 left" → "0 left"). (The turns to his turn-4
 *           pick are the power's turn pips, `heroPowerTurnCountdown`, R-TEXT-TURN-PIPS-01.)
 *   avenge  Handsome's Avenge (3) countdown (the HUD draws it as the shared Avenge tally, have = 3 - avenge), deaths since the last fire: 3, 2, 1, then 0 on the death
 *           that pays (the fire lands on the next beat), then back to 3 as the pill drops; null once both fires are spent
 *   spent   both fires used this combat: the pill dims
 * Charming (owner 2026-12-06, "when an ally is attacked, give it ward. (2 times per combat)") wears the same pill: its Wards
 * left this combat, off its `rosslerCharming` flags. It has no Avenge.
 */
export interface RosslerBadges { pill: string | null; avenge: number | null; spent: boolean }

export function rosslerBadges(
  s: { face: RosslerFace | undefined; picked: boolean; wave: number },
  live: { friendlyDeaths?: number; handsomeFires?: number; charmingFires?: number } = {},
): RosslerBadges {
  if (s.face === 'handsome') {
    const left = Math.max(0, ROSSLER_HANDSOME.perCombat - Math.max(0, live.handsomeFires ?? 0));
    const deaths = Math.max(0, live.friendlyDeaths ?? 0);
    const fires = Math.max(0, live.handsomeFires ?? 0);
    const pending = Math.max(0, Math.min(ROSSLER_HANDSOME.every, deaths - fires * ROSSLER_HANDSOME.every));
    return { pill: `${left} left`, avenge: left > 0 ? ROSSLER_HANDSOME.every - pending : null, spent: left === 0 };
  }
  if (s.face === 'charming') {
    const left = Math.max(0, ROSSLER_CHARMING.perCombat - Math.max(0, live.charmingFires ?? 0));
    return { pill: `${left} left`, avenge: null, spent: left === 0 };
  }
  return { pill: null, avenge: null, spent: false };
}
