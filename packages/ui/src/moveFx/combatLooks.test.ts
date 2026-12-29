import { describe, expect, it } from 'vitest';
import { TENDRIL_TRAIL_TRAVEL_MS } from '../buffFxRender';
import { KEYWORD_LAND_AT_MS } from '../fx/keywordBeam';
import { BLADE_HIT, COMBAT_LOOKS, CRIT_HIT, FLURRY_HIT, RIBBON_HIT, TRIBE_COLOUR, tribeColour } from './combatLooks';
import { type Look, type LookId, LOOKS } from './looks';
import { lightAt, poseAt } from './moveFx';
import { MOVES } from './moves';

const all = Object.keys(COMBAT_LOOKS).map((id): [LookId, Look] => [id as LookId, LOOKS[id as LookId]]);
const ribbons = all.filter(([id]) => id.startsWith('tendril-trail-'));
const hot = (id: LookId): number => Math.min(...LOOKS[id].steps.filter((s) => s.move === 'hot').map((s) => s.at));

describe('R-FX-COMBAT-LOOKS-01: the fight\'s and the minions\' effects as Mike picked them', () => {
  it('each is made of moves that exist, is gone in about a second, and leaves its card at rest', () => {
    for (const [id, l] of all) {
      for (const s of l.steps) expect(MOVES[s.move], `${id} ${s.move}`).toBeDefined();
      expect(l.ms / l.pace, id).toBeLessThanOrEqual(1500);
      for (const on of ['S', 'T'] as const) {
        expect(lightAt(l.steps, on, l.ms, 0).a, `${id} ${on}`).toBe(0);
        if (l.steps.some((s) => s.move === 'leave' && s.on === on)) continue; // the Starform that was pulled in is gone
        const p = poseAt(l.steps, on, l.ms, 0);
        expect([p.s, p.x, p.y, p.r, p.a], `${id} ${on}`).toEqual([1, 0, 0, 0, 1]);
      }
    }
  });
  it('the number, the sound and the keyword wait for the frame it lands', () => {
    for (const [id] of ribbons) expect(hot(id), id).toBe(RIBBON_HIT);
    expect(TENDRIL_TRAIL_TRAVEL_MS).toBe(RIBBON_HIT);
    expect(hot('crit-beam')).toBe(CRIT_HIT);
    expect(hot('gorun-hp')).toBe(BLADE_HIT);
    expect(LOOKS['flurry-beam'].steps.find((s) => s.move === 'lean')!.at).toBe(FLURRY_HIT);
    expect(KEYWORD_LAND_AT_MS).toMatchObject({ W: FLURRY_HIT, CR: CRIT_HIT });
  });
  it('what flies to a minion, and what closes round it, is drawn in front', () => {
    for (const [id, l] of all) for (const s of l.steps) if (['run', 'orb', 'coil', 'bubble', 'orbit'].includes(s.move) && id !== 'starform-create') expect(s.p.over, `${id} ${s.move}`).toBe(1);
  });
  it('a Shout and a trigger play on the medallion', () => {
    for (const id of ['shout-icon-effect', 'medallion'] as const) expect((LOOKS[id] as Look).part?.find, id).toBe('.cgem');
  });
  it('a keyword gained, a Rebirth and a buff are in the color of the tribe', () => {
    for (const id of ['keyword-gain', 'rebirth-flame'] as const) expect((LOOKS[id] as Look).tribe, id).toBe(true);
    for (const [id, l] of ribbons) expect(l.c, id).toBe(tribeColour(id.slice('tendril-trail-'.length)));
    expect(ribbons).toHaveLength(9);
    expect(new Set(Object.values(TRIBE_COLOUR)).size).toBe(Object.keys(TRIBE_COLOUR).length);
    expect(tribeColour('toString')).toBeUndefined();
  });
  it('the immune dome is held inside its own length', () => {
    const l: Look = LOOKS['immune-shield-form'];
    expect(l.rest).toBeGreaterThan(0);
    expect(l.rest!).toBeLessThan(l.ms);
  });
});
