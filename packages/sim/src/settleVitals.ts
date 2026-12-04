import type { CombatResult } from '@game/core';
import { playerLossDamage } from './lobby/runLobby';
import type { RunState } from './state';

/**
 * THE PLAYER'S HEALTH AND ARMOR AFTER A FIGHT'S DAMAGE: the ONE implementation of the settle's pool math. The reducer's
 * `settleCombat` sets `run.resolve` / `run.armor` from it, and the watch screen reads it at its own strike impact
 * (R-SPECTATE-HEALTH-LOSS-01), so the two can never disagree. Pure: reads the run's pools going INTO the hit and `result`.
 *
 *  - OUTSIDE THE LOBBY FAMILY (not Practice / Lobby / Tutorial / Gauntlet / Versus): a loss's `playerDamage`, Armor first.
 *    A lobby, tutorial or Gauntlet seat already took the hit at the table; applying it here too would charge it twice.
 *  - VERSUS (R-VERSUS-HEALTH-01): the resolver's stamped pools (`versusVitals`). A result from before 2026-10-26 carries
 *    none, and nothing moves.
 *  - A LOBBY RUN (lobby / tutorial / Gauntlet / Practice on `normal` health): `playerLossDamage`, Armor first, so the
 *    run lands on the same number the seat's `hit()` will. Invulnerable Practice is excluded (the seat is restored FROM
 *    the run, so damaging the run would undo the invulnerability).
 *
 * `playerLossDamage` reads only the lobby's rules, round and which seats are alive, so seat 0's pools (which the reducer
 * re-seeds from the run before charging) never change the number.
 */
export function settleVitals(
  run: Pick<RunState, 'lobby' | 'mode' | 'resolve' | 'armor' | 'practiceConfig'>,
  result: CombatResult,
): SettledVitals {
  let resolve = run.resolve;
  let armor = run.armor;
  const m = run.mode;
  if (result.result === 'lose' && m !== 'practice' && m !== 'lobby' && m !== 'tutorial' && m !== 'gauntlet' && m !== 'versus') {
    // Armor absorbs the hit first (extra effective HP), the overflow chips Resolve.
    const absorbed = Math.min(armor, result.playerDamage);
    armor -= absorbed;
    resolve = Math.max(0, resolve - (result.playerDamage - absorbed));
  }
  if (m === 'versus' && result.versusVitals) {
    resolve = Math.max(0, result.versusVitals.health);
    armor = Math.max(0, result.versusVitals.armor);
  }
  if (run.lobby && m !== 'versus' && !(m === 'practice' && run.practiceConfig?.health !== 'normal')) {
    const seatSeed = { resolve, armor };
    const seatDmg = playerLossDamage(run.lobby, result);
    if (seatDmg > 0) {
      const fromArmor = Math.min(armor, seatDmg);
      armor -= fromArmor;
      resolve = Math.max(0, resolve - (seatDmg - fromArmor));
    }
    return { resolve, armor, seatSeed };
  }
  return { resolve, armor };
}

/** `seatSeed`: present when the lobby hit applies, the pools going INTO it, which the settle re-seeds lobby seat 0 from
 *  before the table charges it (so the seat's `hit()` and the run's start from the same number). */
export interface SettledVitals { resolve: number; armor: number; seatSeed?: { resolve: number; armor: number } }
