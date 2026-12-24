import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { liveSets, type SetId } from '@game/content';
import {
  NO_STRENGTH_REF, STRENGTH_SETS, STRENGTH_REF_LAST_ROUND, boardPctAtRound, createStrengthProbe, loadRoundSets, loadStrengthReference, roundSetsVersionOf,
  roundWinsOf, strengthRefVersionOf, strengthSetOf, type StrengthSetId,
} from './boardStrength';

/**
 * EVERY LOCATION IS SCORED AGAINST ITS OWN BOARDS (owner 2026-12-17: "only score cascades boards against cascades
 * boards"; R-STRENGTH-SET-01).
 */
const SETS = Object.keys(STRENGTH_SETS) as StrengthSetId[];
const SQL = readFileSync(join(__dirname, '../../../..', 'supabase/migrations/2027-01-13-season-1-strength.sql'), 'utf8');

describe('strength references per Location', () => {
  it('a live Location has its own reference, or its games stay unscored until it does (R-SEASON-05)', () => {
    for (const { id } of liveSets()) {
      if ((SETS as string[]).includes(id)) expect(strengthRefVersionOf(id)).toBe(STRENGTH_SETS[id as StrengthSetId].version);
      else expect(strengthRefVersionOf(id), id).toBe(NO_STRENGTH_REF);
    }
  });

  it.each(SETS)('%s: both files are its own boards, every round, at the version named here and in the SQL', async (set) => {
    for (const [ref, version] of [[await loadStrengthReference(set), STRENGTH_SETS[set].version], [await loadRoundSets(set), STRENGTH_SETS[set].rounds]] as const) {
      expect(ref).toMatchObject({ version, setId: set });
      for (let round = 1; round <= STRENGTH_REF_LAST_ROUND; round++) {
        const boards = ref.waves[String(round)]!;
        expect(boards.length, `${version} round ${round}`).toBeGreaterThan(0);
        expect(boards.every((b) => (b.setId ?? 'set1') === set), `${version} round ${round} holds only ${set} boards`).toBe(true);
        expect(JSON.stringify(boards)).not.toMatch(/"(author|userId|ownerId)"/);
      }
    }
    if (set !== 'set2') { expect(SQL).toContain(`'${STRENGTH_SETS[set].version}'`); expect(SQL).toContain(`'${STRENGTH_SETS[set].rounds}'`); }
  });

  it('a Cascades board is scored by its own reference and refused by The Outskirts\', and the other way round', async () => {
    const [c, o] = [await loadStrengthReference('set5'), await loadStrengthReference('set2')];
    const cascades = { ...c.waves['3']![0]!, wave: 3 };
    const outskirts = { ...o.waves['3']![0]!, wave: 3, setId: 'set2' as SetId };
    expect(createStrengthProbe(cascades, c).total()).toBeGreaterThan(0);
    expect(createStrengthProbe(cascades, o).total()).toBe(0);
    expect(createStrengthProbe(outskirts, o).total()).toBeGreaterThan(0);
    expect(createStrengthProbe(outskirts, c).total()).toBe(0);
  });

  it('a reference board from a game that ended earlier fights as a carried board (R-SEASON-05)', async () => {
    const ref = await loadStrengthReference('set5');
    const [me, final] = [{ ...ref.waves['12']![0]!, wave: 12 }, { ...ref.waves['8']![0]!, wave: 8 }];
    const probe = createStrengthProbe(me, { version: 'x', setId: 'set5', fightsPerRef: 4, repeatTo: 8, waves: { 12: [final] } } as never);
    expect(probe.total()).toBe(32); // 8 boards, 4 fights each
    probe.step(32);
    expect(probe.result()).not.toBeNull();
  });

  it('a round with few boards still gives a score out of 160 and out of 100', async () => {
    const [ref, rounds] = [await loadStrengthReference('set5'), await loadRoundSets('set5')];
    expect(rounds.waves['15']!.length).toBeLessThan(100);
    for (const round of [1, 15]) {
      const board = { ...rounds.waves[String(round)]![0]!, wave: round };
      expect(createStrengthProbe(board, ref).total()).toBe(160);
      const probe = createStrengthProbe(board, rounds);
      expect(probe.total()).toBe(100);
      probe.step(probe.total());
      const wins = roundWinsOf(probe.result(), round);
      expect(wins).not.toBeNull();
      expect(Number.isInteger(wins)).toBe(true);
    }
  });

  it('a board ranks only in a histogram of its own version', () => {
    const board = { setId: 'set5' as SetId, strengthRaw: 0.5 } as never;
    expect(boardPctAtRound(board, 3, { ref: 'set2-v2', waves: {} } as never)).toBeNull();
    expect(strengthRefVersionOf('set5')).toBe('set5-v1');
    expect(roundSetsVersionOf('set2')).toBe('set2-rounds-v1');
    expect(strengthSetOf('set3')).toBe('set2'); // no reference of its own: handed Set 2's, which refuses it
  });
});
