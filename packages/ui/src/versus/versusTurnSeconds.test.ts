/**
 * MORE TIME IN VERSUS (owner 2026-10-30, R-VERSUS-TURN-TIME-01): "let's do a 15% increase in versus/group and a 30%
 * increase for duos". One function (`versusTurnSeconds`, packages/sim/src/versus/constants.ts) is the shop clock the
 * Worker stamps every Versus deadline with and the HUD shows before a deadline exists.
 * 20% MORE (owner 2026-11-28, R-VERSUS-TURN-TIME-03): "add 20% more time to versus game mode rounds across the board".
 * The whole round (mode percent + round 6 / 9 bonus) x1.20, rounded half up.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { LIVE_SHOP_BONUS_SECONDS, VERSUS_TURN_PERCENT, VERSUS_TURN_UPLIFT_PERCENT, versusTurnSeconds } from '@game/sim';
import { standardTurnSeconds } from '../turnClock';

const read = (rel: string): string => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');
/** Half-up rounding in whole percents (exact integer math, as the function does). */
const pctOf = (s: number, pct: number): number => Math.floor((s * pct + 50) / 100);
/** The pre-2026-11-28 round length (R-VERSUS-TURN-TIME-01 + -02), before the +20%. */
const before = (r: number, mode: keyof typeof VERSUS_TURN_PERCENT): number =>
  pctOf(standardTurnSeconds(r), VERSUS_TURN_PERCENT[mode]) + (r === 6 || r === 9 ? 25 : 0);

describe('Versus turn clock per mode (R-VERSUS-TURN-TIME-01)', () => {
  it('1v1 and Group are 15% longer, Duos and Ranked Duos 30% longer (instead of, not on top of)', () => {
    expect(VERSUS_TURN_PERCENT).toEqual({ duel: 115, group: 115, duos: 130, ranked_duos: 130 });
    const rounds = Array.from({ length: 15 }, (_, i) => i + 1);
    const table = (mode: string) => rounds.map((r) => versusTurnSeconds(r, mode));
    // R-VERSUS-TURN-TIME-03 (+20%): 1v1 / Group were 24, 25, 30, 35, 39, 76, 55, 60, 89, 69, 74, 92, 97, 101, 106;
    // Duos / Ranked Duos were 27, 29, 34, 39, 44, 82, 62, 68, 98, 78, 83, 104, 109, 114, 120.
    expect(table('duel')).toEqual([29, 30, 36, 42, 47, 91, 66, 72, 107, 83, 89, 110, 116, 121, 127]);
    expect(table('group')).toEqual(table('duel'));
    expect(table('duos')).toEqual([32, 35, 41, 47, 53, 98, 74, 82, 118, 94, 100, 125, 131, 137, 144]);
    expect(table('ranked_duos')).toEqual(table('duos'));
    expect(versusTurnSeconds(40, 'duel')).toBe(127);
    expect(versusTurnSeconds(40, 'duos')).toBe(144);
  });

  it('is the lobby schedule times the percent, plus the round 6 / 9 bonus, then x1.20, each rounded half up', () => {
    expect(VERSUS_TURN_UPLIFT_PERCENT).toBe(120);
    for (let r = 1; r <= 80; r++) {
      for (const mode of Object.keys(VERSUS_TURN_PERCENT) as (keyof typeof VERSUS_TURN_PERCENT)[]) {
        const s = versusTurnSeconds(r, mode);
        expect(Number.isInteger(s), `r${r} ${mode}`).toBe(true);
        expect(s, `r${r} ${mode}`).toBe(pctOf(before(r, mode), 120));
        // Never less than 20% more, never more than half a second past it.
        expect(s, `r${r} ${mode}`).toBeGreaterThanOrEqual(before(r, mode) * 1.2 - 0.5);
        expect(s, `r${r} ${mode}`).toBeLessThanOrEqual(before(r, mode) * 1.2 + 0.5);
      }
    }
    // 30 s x 1.15 = 34.5 rounds UP to 35 (a float 1.15 would land on 34.4999 and round down); 35 x 1.2 = 42.
    expect(versusTurnSeconds(4, 'duel')).toBe(42);
  });

  it('R-VERSUS-TURN-TIME-02: turns 6 and 9 keep their 25 s bonus (30 s after the +20%) in every live mode; the ranked solo lobby does not', () => {
    expect(LIVE_SHOP_BONUS_SECONDS).toEqual({ 6: 25, 9: 25 });
    for (const mode of Object.keys(VERSUS_TURN_PERCENT) as (keyof typeof VERSUS_TURN_PERCENT)[]) {
      const noBonus = (r: number): number => pctOf(pctOf(standardTurnSeconds(r), VERSUS_TURN_PERCENT[mode]), 120);
      expect([5, 6, 9, 10].map((r) => versusTurnSeconds(r, mode) - noBonus(r)), mode).toEqual([0, 30, 30, 0]);
    }
    // The ranked solo lobby (and Practice / the solo modes) read the plain schedule, unchanged.
    expect([5, 6, 9, 10].map((r) => standardTurnSeconds(r))).toEqual([34, 44, 56, 60]);
  });

  it('an unknown or missing mode reads as the 1v1', () => {
    expect(versusTurnSeconds(3, undefined)).toBe(versusTurnSeconds(3, 'duel'));
    expect(versusTurnSeconds(3, 'nope')).toBe(versusTurnSeconds(3, 'duel'));
    expect(versusTurnSeconds(3, 'toString')).toBe(versusTurnSeconds(3, 'duel'));
  });

  it('the Worker deadlines and the HUD face read this one function with the match mode', () => {
    const group = read('../../../../workers/versus/src/core/groupMatch.ts');
    expect(group.match(/versusTurnSeconds\((?:round|m\.round), m\.options\.mode\) \* 1000/g)?.length).toBe(2);
    expect(group).not.toMatch(/function turnSeconds/);
    const room = read('../../../../workers/versus/src/core/roomCore.ts');
    expect(room).toMatch(/return versusTurnSeconds\(round, mode\);/);
    const hud = read('./VersusHud.tsx');
    expect(hud).toMatch(/turnClock\.set\(versusTurnSeconds\(run\.wave, match\?\.options\?\.mode/);
    expect(hud).not.toMatch(/standardTurnSeconds/);
  });
});
