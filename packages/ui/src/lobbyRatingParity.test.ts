import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import {
  DUOS_RANK_RULES, RANK_RULES, RANK_SEASON, STRENGTH_BOT_RATE, STRENGTH_PRIOR_FIGHTS, STRENGTH_PRIOR_WINS, STRENGTH_TIERS,
  compareRank, lobbyStrengthOf, positionFromMmr, rankTopDivision, resolveRank, strengthTierOf, type StrengthInput,
} from '@game/sim';
import {
  RANK_DIVISION_POINTS, RANK_DIVISIONS_PER_MEDAL, RANK_PLACEMENT_AWARDS_BY_MEDAL, RANK_RULES_VERSION, RANK_SEASON as SERVER_SEASON,
  RANK_TOP_DIVISION, resolveRankOutcome,
  STRENGTH_BOT_RATE as SERVER_BOT_RATE, STRENGTH_PRIOR_FIGHTS as SERVER_PRIOR_FIGHTS, STRENGTH_PRIOR_WINS as SERVER_PRIOR_WINS,
  STRENGTH_TIER_BRUTAL, STRENGTH_TIER_EVEN, STRENGTH_TIER_HARD, lobbyStrengthValue, strengthTierOf as serverStrengthTierOf,
} from '../../../supabase/functions/_shared/lobbyRating';

/**
 * THE MMR LADDER — server ↔ client PARITY (owner 2026-11-28, R-RANK-MMR-01; succeeds the 2026-09-20 medal-gate test).
 *
 * The rules live in THREE places: `packages/sim/src/rank.ts` (the client), `supabase/functions/_shared/lobbyRating.ts`
 * (the Edge Function's and the Versus Worker's runtime check — a plain TS module, IMPORTED here and driven through the
 * same states) and the `settle_rank` / `settle_duos_rank` plpgsql functions (the writers; their constants are read out
 * of the migration TEXT here, and `packages/sim/src/mmrLadder.db.test.ts` EXECUTES them against `resolveRank`). If
 * someone re-tunes the ladder in one place and not the others, CI fails here rather than the copies silently
 * disagreeing in production; the Edge Function's `parity` flag is the last line for the SQL body itself.
 */
const repoRoot = join(__dirname, '../../..');
const soloSrc = readFileSync(join(repoRoot, 'supabase/migrations/2026-12-02-mmr-ladder.sql'), 'utf8').replace(/\r\n/g, '\n');
const duosSrc = readFileSync(join(repoRoot, 'supabase/migrations/2026-12-02-mmr-ladder-duos.sql'), 'utf8').replace(/\r\n/g, '\n');
/** The LIVE settle_rank / settle_duos_rank: the latest migration that defines them. Season 0 (owner 2026-12-14) re-issued
 *  the 2026-12-05 retune verbatim with the season read from `rank_season()`; seasonZero.db.test.ts proves "verbatim". */
const settleSrc = readFileSync(join(repoRoot, 'supabase/migrations/2027-01-06-season-0.sql'), 'utf8').replace(/\r\n/g, '\n');
/** The one place SQL keeps the live season: `rank_season()` returns a literal, in the newest migration that defines it. */
const sqlSeason = (): string => readdirSync(join(repoRoot, 'supabase/migrations')).filter((f) => f.endsWith('.sql')).sort()
  .flatMap((f) => [...readFileSync(join(repoRoot, 'supabase/migrations', f), 'utf8').matchAll(/create or replace function public\.rank_season\(\)[\s\S]*?\$\$\s*select\s+(\d+)\s*\$\$/g)])
  .at(-1)![1]!;
const ledgerSrc = readFileSync(join(repoRoot, 'supabase/migrations/2026-09-22-fight-ledger.sql'), 'utf8');

/** A `name constant type := value;` declaration inside the function body that starts at `marker`. */
function sqlConst(src: string, marker: string, name: string): string {
  const body = src.slice(src.indexOf(marker));
  const m = new RegExp(`${name}\\s+constant\\s+[a-z0-9\\[\\]]+\\s*:=\\s*([^;]+);`).exec(body);
  if (!m) throw new Error(`could not find ${name} after ${marker}`);
  return m[1]!.trim();
}
/** `array[[1, 2], [3, 4]]` → [[1, 2], [3, 4]]. */
const table = (literal: string): number[][] =>
  [...literal.replace(/\s+/g, ' ').matchAll(/\[([-0-9, ]+)\]/g)].map((m) => m[1]!.split(',').map((n) => Number(n.trim())));

const SOLO = 'create or replace function public.settle_rank';
const DUOS = 'create or replace function public.settle_duos_rank';

describe('MMR ladder — constants agree across the three copies', () => {
  it('the shared Edge Function module equals RANK_RULES', () => {
    expect(RANK_PLACEMENT_AWARDS_BY_MEDAL.map((r) => [...r])).toEqual(RANK_RULES.placementAwardsByMedal.map((r) => [...r]));
    expect(RANK_DIVISION_POINTS).toBe(RANK_RULES.divisionPoints);
    expect(RANK_DIVISIONS_PER_MEDAL).toBe(RANK_RULES.divisionsPerMedal);
    expect(RANK_TOP_DIVISION).toBe(rankTopDivision());
    expect(RANK_RULES_VERSION).toBe(RANK_RULES.rulesVersion);
    expect(SERVER_SEASON).toBe(RANK_SEASON);
    expect([RANK_DIVISION_POINTS, RANK_DIVISIONS_PER_MEDAL, RANK_TOP_DIVISION, RANK_RULES_VERSION], 'owner 2026-11-28: 250 per division, 4 per medal').toEqual([250, 4, 23, 2]);
  });

  it('settle_rank carries the same numbers', () => {
    expect(sqlConst(settleSrc, SOLO, 'c_season')).toBe('public.rank_season()');
    expect(sqlSeason(), 'SQL, the client and the Edge Function name the same season').toBe(String(RANK_SEASON));
    expect(sqlConst(settleSrc, SOLO, 'c_rules')).toBe(String(RANK_RULES.rulesVersion));
    expect(sqlConst(settleSrc, SOLO, 'c_cap')).toBe(String(RANK_RULES.divisionPoints));
    expect(sqlConst(settleSrc, SOLO, 'c_top')).toBe(String(rankTopDivision()));
    expect(sqlConst(settleSrc, SOLO, 'c_per_medal')).toBe(String(RANK_RULES.divisionsPerMedal));
    expect(table(sqlConst(settleSrc, SOLO, 'c_awards'))).toEqual(RANK_RULES.placementAwardsByMedal.map((r) => [...r]));
    const body = settleSrc.slice(settleSrc.indexOf(SOLO));
    expect(body, 'the award reads the medal the game STARTED in').toContain('v_base := c_awards[least(d0 / c_per_medal, 5) + 1][p_placement];');
    expect(body, 'the only floor is 0').toContain('v_mmr := greatest(0, c_cap * d0 + p0 + v_base);');
    expect(body, 'no gates: the division is the MMR over 250').toContain('d1 := least(c_top, v_mmr / c_cap);');
    expect(body, 'no strength bonus').not.toContain('c_bonus');
    expect(body).not.toContain('c_promo_landing');
  });

  it('settle_duos_rank carries DUOS_RANK_RULES', () => {
    expect(sqlConst(settleSrc, DUOS, 'c_season')).toBe('public.rank_season()');
    expect(sqlConst(settleSrc, DUOS, 'c_rules')).toBe(String(DUOS_RANK_RULES.rulesVersion));
    expect(sqlConst(settleSrc, DUOS, 'c_cap')).toBe(String(DUOS_RANK_RULES.divisionPoints));
    expect(sqlConst(settleSrc, DUOS, 'c_top')).toBe(String(rankTopDivision(DUOS_RANK_RULES)));
    expect(sqlConst(settleSrc, DUOS, 'c_per_medal')).toBe(String(DUOS_RANK_RULES.divisionsPerMedal));
    expect(table(sqlConst(settleSrc, DUOS, 'c_awards'))).toEqual(DUOS_RANK_RULES.placementAwardsByMedal.map((r) => [...r]));
  });

  it('the profile constraints hold the 24 × 250 shape', () => {
    expect(soloSrc).toContain('check (rank_division between 0 and 23);');
    expect(soloSrc).toContain('check (rank_points >= 0 and (rank_division = 23 or rank_points <= 249));');
    expect(duosSrc).toContain('check (points >= 0 and (division = 23 or points <= 249));');
  });

  it('the lobby-strength constants still agree (recorded on the result, never awarded)', () => {
    expect(SERVER_PRIOR_WINS).toBe(STRENGTH_PRIOR_WINS);
    expect(SERVER_PRIOR_FIGHTS).toBe(STRENGTH_PRIOR_FIGHTS);
    expect(SERVER_BOT_RATE).toBe(STRENGTH_BOT_RATE);
    expect(STRENGTH_TIER_EVEN).toBe(STRENGTH_TIERS.even);
    expect(STRENGTH_TIER_HARD).toBe(STRENGTH_TIERS.hard);
    expect(STRENGTH_TIER_BRUTAL).toBe(STRENGTH_TIERS.brutal);
    expect(sqlConst(soloSrc, SOLO, 'c_prior_wins')).toBe(String(STRENGTH_PRIOR_WINS));
    expect(sqlConst(soloSrc, SOLO, 'c_prior_fights')).toBe(String(STRENGTH_PRIOR_FIGHTS));
    expect(Number(sqlConst(soloSrc, SOLO, 'c_bot_rate'))).toBe(STRENGTH_BOT_RATE);
    expect(sqlConst(soloSrc, SOLO, 'c_tier_even')).toBe(String(STRENGTH_TIERS.even));
    expect(sqlConst(soloSrc, SOLO, 'c_tier_hard')).toBe(String(STRENGTH_TIERS.hard));
    expect(sqlConst(soloSrc, SOLO, 'c_tier_brutal')).toBe(String(STRENGTH_TIERS.brutal));
    expect(soloSrc, 'still the field going in').toContain('x.lobby_seed <> p_seed');
    const tables: StrengthInput[][] = [
      [],
      Array.from({ length: 7 }, (_, i) => ({ key: `bot:hybrid:h${i}`, fights: 0, wins: 0 })),
      Array.from({ length: 7 }, (_, i) => ({ key: `a|h${i}|1`, fights: 200, wins: 140 })),
      [{ key: 'a|h|1', fights: 12, wins: 10 }, { key: 'b|h|2', fights: 3, wins: 0 }, { key: 'bot:hybrid:x', fights: 0, wins: 0 }, { key: 'd|h|4', fights: 30, wins: 22 }],
    ];
    for (const inputs of tables) {
      const client = lobbyStrengthOf(inputs);
      expect(lobbyStrengthValue(inputs), JSON.stringify(inputs)).toBe(client.value);
      expect(serverStrengthTierOf(client.value)).toBe(client.tier);
      expect(strengthTierOf(client.value)).toBe(client.tier);
    }
  });

  it('the JSON shapes still name every RankResult key the client parses', () => {
    for (const key of ['runId', 'seasonId', 'rulesVersion', 'revisionBefore', 'revisionAfter', 'placement', 'before', 'after',
      'baseDelta', 'appliedDelta', 'cappedPoints', 'wasPromotionGame', 'promotionKind', 'requiredFinish',
      'promotionUnlocked', 'promoted', 'wasDemotionGame', 'demotionUnlocked', 'demoted', 'highestAfter', 'divisionIndex', 'points', 'demotionReady',
      'strengthBonus', 'lobbyStrength']) {
      expect(ledgerSrc, `rank_result_json must emit '${key}'`).toContain(`'${key}'`);
    }
  });
});

describe('MMR ladder — transition parity (sim resolver ↔ Edge Function mirror)', () => {
  it('every MMR from 0 to 6500 × every placement agrees field-for-field', () => {
    let checked = 0;
    for (let mmr = 0; mmr <= 6500; mmr += 7) {
      const start = positionFromMmr(mmr);
      for (let placement = 1; placement <= 8; placement++) {
        const client = resolveRank(start, placement);
        const server = resolveRankOutcome(start, placement);
        const label = `MMR ${mmr}, placement ${placement}`;
        expect(server.after, label).toEqual(client.after);
        expect([server.baseDelta, server.appliedDelta, server.cappedPoints, server.promoted, server.demoted, server.strengthBonus], label)
          .toEqual([client.baseDelta, client.appliedDelta, client.cappedPoints, client.promoted, client.demoted, client.strengthBonus]);
        expect([server.wasPromotionGame, server.wasDemotionGame, server.promotionUnlocked, server.demotionUnlocked, server.promotionKind, server.requiredFinish], label)
          .toEqual([false, false, false, false, null, null]);
        expect(compareRank(server.after, client.after), label).toBe(0);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(7000);
  });

  it('the owner\'s example agrees on both: reach Diamond, lose the next game, back in Platinum', () => {
    const start = positionFromMmr(3990);                // Platinum IV 240
    const up = resolveRankOutcome(start, 1);            // +70 (the Platinum table) → Diamond I 60
    expect(up.after).toEqual(resolveRank(start, 1).after);
    expect(up.after).toEqual({ divisionIndex: 16, points: 60, demotionReady: false });
    const down = resolveRankOutcome(up.after, 8);       // −100 (the Diamond table) → Platinum IV 210
    expect(down.after).toEqual(resolveRank(up.after, 8).after);
    expect(down.after).toEqual({ divisionIndex: 15, points: 210, demotionReady: false });
    expect([up.promoted, down.demoted]).toEqual([true, true]);
  });

  it('both reject the same invalid placements', () => {
    for (const bad of [0, 9, 1.5, Number.NaN]) {
      expect(() => resolveRank({ divisionIndex: 5, points: 50 }, bad)).toThrow();
      expect(() => resolveRankOutcome({ divisionIndex: 5, points: 50 }, bad)).toThrow();
    }
  });
});
