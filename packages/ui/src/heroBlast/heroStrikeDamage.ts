import { playerLossDamage, playerOpponent, runLossCap, type RunState } from '@game/sim';

/**
 * THE BLOW the winning hero lands after a fight, exactly as the engine decided it (moved out of `Recruit.tsx` so
 * both hero attack styles, and their tests, read the one definition).
 *
 * A LOSS is what the player takes: `playerLossDamage`, the same function the settle uses (combat damage only,
 * owner ruling 2026-08-04), or the capped `playerDamage` outside a lobby. A WIN is what the foe takes: the sim's
 * mirror of the same formula (`enemyDamage`), capped the same way.
 */
export function heroStrikeDamage(run: Pick<RunState, 'lobby' | 'mode' | 'lastCombat' | 'wave'>, won: boolean): number {
  // VERSUS reads the same blow since 2026-10-26 (R-VERSUS-HEALTH-01): the resolver stamped the lobby cap on its result,
  // and its display lobby carries the lobby's own cap table, so the lines below land on the resolver's number.
  const cap = runLossCap(run); // the run's own cap table (the Gauntlet has its own)
  if (won) return Math.min(run.lastCombat?.enemyDamage ?? 0, cap);
  return run.lobby && run.mode !== 'practice' && run.lastCombat
    ? playerLossDamage(run.lobby, run.lastCombat)
    : Math.min(run.lastCombat?.playerDamage ?? 0, cap);
}

/**
 * WHAT THE DAMAGE FORMATION SHOWS for this blow (owner ask 2026-09-28), every number read off the engine's result:
 *  - `hero`: the striking side's tier term, and `minions`: each surviving minion's tier, left to right, with its uid
 *    (`damageBreakdown` on a loss, `enemyDamageBreakdown` on a win);
 *  - `full`: the blow before the round cap (`playerDamageUncapped` on a loss, `enemyDamage` on a win);
 *  - `total`: the blow that lands (`heroStrikeDamage`), and `cap`: the round cap the run loop stamped (`damageCap`).
 *
 * A result recorded before those fields existed plays what it knows: no breakdown = no minion or hero numbers (just
 * the blow); no stamped cap = no cap beat, and the full number IS the blow (never a number the screen made up).
 */
export interface HeroStrikeNumbers {
  hero: number | null;
  minions: { tier: number; uid: string | null }[];
  full: number;
  total: number;
  /** Non-null only when the cap beat plays (the full blow was cut to it). */
  cap: number | null;
}

export function heroStrikeNumbers(run: Pick<RunState, 'lobby' | 'mode' | 'lastCombat' | 'wave'>, won: boolean): HeroStrikeNumbers {
  const total = heroStrikeDamage(run, won);
  const lc = run.lastCombat;
  // VERSUS 1v1 / Group: the formation shows just the blow. A DUOS tag-team fight (Versus Duos, Ranked Duos: the result
  // carries `tagTeam`) shows the full formation (owner 2026-11-02, R-DUOS-FLYIN-01: the teammate minions that fly into
  // the empty slots "DO deal more dmg to opponents as the filled in slots tally up for damage"), so each flown-in body's
  // tier visibly rises from its slot. The resolver capped `enemyDamage` on the winner's view, so the full blow there is
  // the breakdown's own sum (tier + every survivor, flown in included).
  const duos = run.mode === 'versus' && !!lc?.tagTeam;
  if (run.mode === 'versus' && !duos) return { hero: null, minions: [], full: total, total, cap: null };
  const bd = won ? lc?.enemyDamageBreakdown : lc?.damageBreakdown;
  const stampedCap = typeof lc?.damageCap === 'number' ? lc.damageCap : null;
  const sum = bd ? bd.oppTier + bd.survivorTiers.reduce((a, t) => a + t, 0) : null;
  const before = duos && sum !== null ? sum : won ? lc?.enemyDamage : lc?.playerDamageUncapped;
  const cut = stampedCap !== null && typeof before === 'number' && before > total;
  return {
    hero: bd ? bd.oppTier : null,
    minions: bd ? bd.survivorTiers.map((tier, i) => ({ tier, uid: bd.survivorUids?.[i] ?? null })) : [],
    full: cut ? before : total,
    total,
    cap: cut ? stampedCap : null,
  };
}

/**
 * DOES THIS BLOW KNOCK THE STRUCK PLAYER OUT? (owner ask 2026-09-29: "if a player knocks someone out, it always plays
 * the huge animation"). Read at the start of the post-combat sequence, BEFORE the settle, off the state the engine
 * settles from, with the engine's own charge rules: the blow (`heroStrikeDamage`) through Armor, then Resolve, and a
 * seat whose Resolve + Armor reaches 0 is out (`hitSeat` + `knockOutIfDead` in `@game/sim`'s run lobby). Nothing is
 * decided here that the settle does not decide the same way:
 *  - YOUR LOSS: your pools going in are the run's (`settleCombat` re-seeds seat 0 from them before charging it).
 *    Invulnerable Practice (any health but `normal`) never knocks you out: the settle restores the seat.
 *  - YOUR WIN: the paired foe seat's pools. A GHOST (a bye, or a stand-in for a seat with no board) is already out and
 *    is never charged, so it is never a knockout; outside a lobby there is no seat to knock out. An INVULNERABLE seat
 *    (the Gauntlet opponent, R-GAUNTLET-02) takes no damage and is never eliminated, so it is never a knockout either.
 * Presentation only: it picks which version of the attack plays (`attackTier` in `../heroAttack/tiers.ts`).
 */
export function heroStrikeKnockout(
  run: Pick<RunState, 'lobby' | 'mode' | 'lastCombat' | 'wave' | 'resolve' | 'armor' | 'practiceConfig'>,
  won: boolean,
): boolean {
  const dmg = heroStrikeDamage(run, won);
  if (!(dmg > 0)) return false;
  // VERSUS (R-VERSUS-HEALTH-01): the struck player's pools. Its display lobby's foe seat is `invulnerable` only so that
  // nothing local ever settles it; it does take the blow, so its pools (the server's record) decide the knockout.
  if (run.mode === 'versus' && won) {
    const foe = run.lobby ? playerOpponent(run.lobby) : null;
    return !!foe && Math.max(0, foe.seat.resolve) + Math.max(0, foe.seat.armor) <= dmg;
  }
  if (!won) {
    if (run.mode === 'practice' && run.practiceConfig?.health !== 'normal') return false;
    return Math.max(0, run.resolve) + Math.max(0, run.armor) <= dmg;
  }
  if (!run.lobby) return false;
  const foe = playerOpponent(run.lobby);
  if (!foe || foe.ghost || !foe.seat.alive || foe.seat.invulnerable) return false;
  return Math.max(0, foe.seat.resolve) + Math.max(0, foe.seat.armor) <= dmg;
}

/**
 * THE PLAYER'S HEALTH AND ARMOR ONCE THE BLOW LANDS, exactly as the reducer's `settleCombat` leaves the run's pools
 * (R-SPECTATE-HEALTH-LOSS-01, owner report 2026-12-03: "when spectating, when the player loses, the health doesnt update
 * for a few seconds"). The watch screen swallows the strike's `settleCombat` dispatch and used to wait for the watched
 * player's own settled frame, which follows THEIR clock, not the replay on this screen. It reads this instead, at its
 * own impact, from the fight result it already has. The same branches as the settle, in the same order:
 *  - outside the lobby family (not Practice / Lobby / Tutorial / Gauntlet / Versus): a loss's `playerDamage`, Armor first;
 *  - VERSUS: the resolver's stamped pools (`versusVitals`), when the result carries them;
 *  - a LOBBY run (not invulnerable Practice): `playerLossDamage` off the run's own pools, Armor first.
 * Pure, presentation only: the settled frame that follows lands on the same numbers.
 */
export function settledVitals(
  run: Pick<RunState, 'lobby' | 'mode' | 'lastCombat' | 'resolve' | 'armor' | 'practiceConfig'>,
): { resolve: number; armor: number } {
  let resolve = run.resolve;
  let armor = run.armor;
  const lc = run.lastCombat;
  if (!lc) return { resolve, armor };
  const hit = (dmg: number): void => {
    if (!(dmg > 0)) return;
    const fromArmor = Math.min(armor, dmg);
    armor -= fromArmor;
    resolve = Math.max(0, resolve - (dmg - fromArmor));
  };
  const m = run.mode;
  if (lc.result === 'lose' && m !== 'practice' && m !== 'lobby' && m !== 'tutorial' && m !== 'gauntlet' && m !== 'versus') hit(lc.playerDamage);
  if (m === 'versus' && lc.versusVitals) {
    resolve = Math.max(0, lc.versusVitals.health);
    armor = Math.max(0, lc.versusVitals.armor);
  }
  if (run.lobby && m !== 'versus' && !(m === 'practice' && run.practiceConfig?.health !== 'normal')) hit(playerLossDamage(run.lobby, lc));
  return { resolve, armor };
}
