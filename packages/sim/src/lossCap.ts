/**
 * THE ROUND LOSS CAP, as a dependency-free module (2026-10-26). The table itself is unchanged; it lives here so the
 * Versus resolver's server bundle (`versus/server.ts`, which must never import the reducer's VALUES) caps a lost
 * round with the SAME function the lobby does (owner 2026-10-26: Versus uses the lobby's damage and cap).
 * `reducer.ts` re-exports it, so every existing `import { lossDamageCap } from './reducer'` is unchanged.
 */

/** Loss-damage cap by round — the most Resolve (Health) a single loss can cost, ramping up as the game escalates:
 *  5 (rounds 1–3), 10 (4–7), 15 (8–11), 20 (12–14), then UNCAPPED (full damage) from round 15 on (owner ask
 *  2026-10-02: "on turn 15 it should become uncapped"; it was 20 through round 15 before). The normal game's
 *  table only: a lobby with its own `lossCaps` (the Gauntlet) reads that instead, via `roundLossCap`. Each mode's
 *  earlier LIFT (top 4, top 2 teams, round 12) sits on top of this table: `capLifted` / `modeLossCap` below. */
export function lossDamageCap(wave: number): number {
  return wave <= 3 ? 5 : wave <= 7 ? 10 : wave <= 11 ? 15 : wave <= 14 ? 20 : Infinity;
}

/**
 * WHEN THE CAP LIFTS, per mode (owner 2026-12-01, R-LOSS-CAP-LIFT-01: "uncap damage in top 4 now. for duos, it is
 * uncapped at top 2 teams. for versus modes, uncap at round 12 for now."). The round table above still applies until
 * the lift; the lift only ever makes a round UNCAPPED earlier, never capped longer (round 15 still uncaps everyone).
 *  - SOLO lobby (ranked, unrated, practice, tutorial tables): uncapped once 4 or fewer seats are alive ENTERING the
 *    round (the "top 4": every seat still in is guaranteed a top-4 place).
 *  - RANKED DUOS (four teams of two, one shared pool per team): uncapped once 2 or fewer teams are alive.
 *  - VERSUS (1v1, the group round robin, Versus Duos): uncapped from round 12.
 * The one table of thresholds; every reader (the sim's settles, the Versus resolvers, the HUD, the rail, the fight
 * recap, the hero strike) asks `capLifted` through `roundLossCap` / `modeLossCap`, so presentation and sim agree.
 */
export const CAP_LIFT = {
  /** Solo lobby: seats alive at or under this → uncapped. */
  soloSeatsAlive: 4,
  /** Ranked Duos: teams alive at or under this → uncapped. */
  duosTeamsAlive: 2,
  /** Versus modes: this round and later → uncapped. */
  versusRound: 12,
} as const;

/** A mode's lift rule, plain data so a lobby view can carry it in its rules: alive bodies (seats or teams) at or under
 *  `alive` lift the cap; `fromRound` and later lift the cap. Either, both or neither. */
export interface CapLiftRule {
  alive?: number;
  fromRound?: number;
}

export const SOLO_CAP_LIFT: CapLiftRule = { alive: CAP_LIFT.soloSeatsAlive };
export const DUOS_CAP_LIFT: CapLiftRule = { alive: CAP_LIFT.duosTeamsAlive };
export const VERSUS_CAP_LIFT: CapLiftRule = { fromRound: CAP_LIFT.versusRound };

/** Has the cap lifted for `round`, with `alive` bodies (seats or teams, per the rule) still in? Unknown alive = no
 *  alive-based lift (a reader without the table's state falls back to the round table). */
export function capLifted(rule: CapLiftRule | undefined, round: number, alive?: number): boolean {
  if (!rule) return false;
  if (rule.fromRound !== undefined && round >= rule.fromRound) return true;
  if (rule.alive !== undefined && alive !== undefined && alive <= rule.alive) return true;
  return false;
}

/** The normal table with a mode's lift on top: Infinity once lifted, else `lossDamageCap(round)`. */
export function modeLossCap(rule: CapLiftRule | undefined, round: number, alive?: number): number {
  return capLifted(rule, round, alive) ? Infinity : lossDamageCap(round);
}
