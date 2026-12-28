import { readFileSync } from 'node:fs';
import { EQUIPMENT_INDEX } from '@game/content';
import { describe, expect, it } from 'vitest';
import { equipReach, gearEnds } from './gearFx';
import { GEAR_LOOKS, SHOCK_HIT, SPIRIT_HIT } from './gearLooks';
import type { Look } from './look';
import { isLook } from './looks';
import { lightAt, poseAt } from './moveFx';

const src = (f: string): string => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const all = Object.entries(GEAR_LOOKS) as [string, Look][];
const body = (uid: string, tribe: string): never => ({ uid, cardId: 'none', tribe, attack: 1, health: 1, keywords: [], golden: false } as never);

describe('R-FX-GEAR-LOOKS-01: the Equipment items play the effects Mike picked', () => {
  it('every one of them is a look that an Equipment names, so using it plays it', () => {
    const named = new Set(Object.values(EQUIPMENT_INDEX).map((e) => e.useFxId));
    expect(all).toHaveLength(11);
    for (const [id] of all) { expect(named, id).toContain(id); expect(isLook(id), id).toBe(true); }
  });
  it('what lands on a minion is drawn in front of it', () => {
    for (const [id, l] of all) if (l.from) expect(l.front, id).toBe(true);
    expect((GEAR_LOOKS['prismatic-pick'] as Look).above).toBe(true); // over the window it opens
  });
  it('one that travels leaves its Equipment button', () => {
    const at = { x: 10, y: 20 };
    for (const [id, l] of all) if (id !== 'prismatic-pick') expect(gearEnds(id, at, undefined)?.from, id).toEqual(l.from ? at : undefined);
  });
  it('each is over in about a second, and what moved is back at rest', () => {
    for (const [id, l] of all) {
      expect(l.ms / l.pace, id).toBeLessThanOrEqual(1200);
      for (const on of ['S', 'T'] as const) {
        const p = poseAt(l.steps, on, l.ms, 0);
        expect([p.s, p.x, p.y, p.r, p.a], `${id} ${on}`).toEqual([1, 0, 0, 0, 1]);
        expect(lightAt(l.steps, on, l.ms, 0).a, id).toBe(0);
      }
    }
  });
  it('the beam and the line land when the rest of the game waits for them', () => {
    expect(GEAR_LOOKS.spiritbinder.steps.find((s) => s.move === 'hot')!.at).toBe(SPIRIT_HIT);
    expect(GEAR_LOOKS.deathfibrillator.steps.find((s) => s.move === 'core')!.at).toBe(SHOCK_HIT);
    expect(src('Recruit.tsx')).toContain('getEquipFxConfig().useDelayMs + SHOCK_HIT');
  });
  it('an Equipment nobody aims runs to exactly the minions it changed', () => {
    const run = { board: [body('a', 'beast'), body('b', 'kobold'), body('c', 'kobold'), body('d', 'kobold'), body('e', 'beast')], shop: [{ uid: 's1', cardId: 'b2_cluck' }, { uid: 's2', cardId: 'growth' }] as never };
    expect(equipReach('blast_pump', run)).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(equipReach('dueling_rubettas', run)).toEqual(['b', 'd']);
    expect(equipReach('dueling_rubettas', { ...run, board: run.board.slice(1, 2) })).toEqual(['b']); // one Kobold is hit once
    expect(equipReach('dueling_rubettas', { ...run, board: [] })).toEqual([]);
    expect(equipReach('stellar_lens', run)).toEqual(['s1']); // not the spell
    expect(equipReach('bloodpot', run)).toBeUndefined();
    expect(src('Recruit.tsx')).toContain('reach: equipReach(eq.id, run)');
  });
});
