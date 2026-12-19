/**
 * R-LOSS-CAP-LIFT-01 (owner 2026-12-01): "+10 armor to all heroes across the board and uncap damage in top 4 now. for
 * duos, it is uncapped at top 2 teams. for versus modes, uncap at round 12 for now."
 *
 * The round table (5 / 10 / 15 / 20, uncapped from round 15) still applies until a mode's lift:
 *  - solo lobby: 4 or fewer seats alive entering the round;
 *  - Ranked Duos: 2 or fewer teams alive;
 *  - Versus (1v1, group, Versus Duos): round 12 and later.
 * One function (`capLifted` / `modeLossCap`, lossCap.ts) answers it for the sim, the Versus resolvers and the UI.
 */
import { describe, expect, it } from 'vitest';
import { CAP_LIFT, capLifted, DUOS_CAP_LIFT, lossDamageCap, modeLossCap, SOLO_CAP_LIFT, VERSUS_CAP_LIFT } from './lossCap';
import { roundLossCap, runLossCap, seatsAliveOf } from './reducer';
import { playerLossDamage } from './lobby/runLobby';
import { rankedDuosRoundCap, versusRoundCap } from './versus/vitals';
import { GAUNTLET_LOSS_CAPS } from './lobby/gauntlet';
import { HEROES } from './heroes';
import type { CombatResult } from '@game/core';

const seats = (alive: number, total = 8) => Array.from({ length: total }, (_, i) => ({ alive: i < alive }));

describe('the thresholds, in one config', () => {
  it('top 4 seats, top 2 teams, round 12', () => {
    expect(CAP_LIFT).toEqual({ soloSeatsAlive: 4, duosTeamsAlive: 2, versusRound: 12 });
  });
});

describe('solo lobby: uncapped at 4 or fewer seats alive', () => {
  it('5 alive keeps the round table; 4 alive lifts it', () => {
    expect(modeLossCap(SOLO_CAP_LIFT, 8, 5)).toBe(15);
    expect(modeLossCap(SOLO_CAP_LIFT, 8, 4)).toBe(Infinity);
    expect(modeLossCap(SOLO_CAP_LIFT, 2, 4)).toBe(Infinity); // the lift is not round-gated
  });

  it('a lobby reads it through roundLossCap with its seats alive; no lobby = the table only', () => {
    expect(roundLossCap({}, 9, seatsAliveOf({ seats: seats(5) }))).toBe(15);
    expect(roundLossCap({}, 9, seatsAliveOf({ seats: seats(4) }))).toBe(Infinity);
    expect(roundLossCap(undefined, 9, 2)).toBe(lossDamageCap(9));
    expect(roundLossCap({}, 15, 8), 'round 15 still uncaps everyone').toBe(Infinity);
  });

  it('the player loss and the HUD read the same answer', () => {
    const lost = { result: 'lose', playerDamage: 40 } as unknown as CombatResult;
    expect(playerLossDamage({ rules: {} as never, round: 9, seats: seats(5) as never }, lost)).toBe(15);
    expect(playerLossDamage({ rules: {} as never, round: 9, seats: seats(4) as never }, lost)).toBe(40);
    expect(runLossCap({ wave: 9, lobby: { rules: {}, seats: seats(4) } as never })).toBe(Infinity);
    expect(runLossCap({ wave: 9, lobby: { rules: {}, seats: seats(5) } as never })).toBe(15);
  });

  it('the Gauntlet keeps its own table', () => {
    expect(roundLossCap({ lossCaps: [...GAUNTLET_LOSS_CAPS] }, 1, 2)).toBe(GAUNTLET_LOSS_CAPS[0]);
  });
});

describe('Ranked Duos: uncapped at 2 or fewer teams alive', () => {
  it('3 teams keep the table; 2 teams lift it', () => {
    expect(rankedDuosRoundCap(6, 3)).toBe(10);
    expect(rankedDuosRoundCap(6, 2)).toBe(Infinity);
    expect(capLifted(DUOS_CAP_LIFT, 6, 2)).toBe(true);
  });

  it('its rail view carries the same lift as 4 seats (2 teams of 2)', () => {
    const rules = { capLift: { alive: 2 * CAP_LIFT.duosTeamsAlive } };
    expect(roundLossCap(rules, 6, 6)).toBe(10);
    expect(roundLossCap(rules, 6, 4)).toBe(Infinity);
  });
});

describe('Versus modes: uncapped from round 12', () => {
  it('round 11 keeps the table; round 12 lifts it', () => {
    expect(versusRoundCap(11)).toBe(15);
    expect(versusRoundCap(12)).toBe(Infinity);
  });

  it('the Versus rail view reads the same rule (seats alive play no part)', () => {
    expect(roundLossCap({ capLift: VERSUS_CAP_LIFT }, 11, 2)).toBe(15);
    expect(roundLossCap({ capLift: VERSUS_CAP_LIFT }, 12, 2)).toBe(Infinity);
  });
});

describe('+10 Armor on every hero (owner 2026-12-01)', () => {
  it('every hero carries the stamp and at least 11 Armor (the lowest was 1)', () => {
    for (const h of HEROES) expect(h.armor, h.id).toBeGreaterThanOrEqual(11);
  });

  it('pinned examples from the 2026-11-30 values', () => {
    const armor = (id: string): number => HEROES.find((h) => h.id === id)!.armor;
    expect(armor('warden')).toBe(21); // was 11
  });
});
