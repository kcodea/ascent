import { describe, expect, it } from 'vitest';
import { createRun, heroPowerParts, heroPowerText, type RunState } from './index';
import { ANCIENT_PAIRINGS, type AncientId } from './ancients';

/** R-TEXT-POWER-TIP-SECTIONS-01: the hover's two sections are the combined power text, cut, for EVERY pairing. */
const paired = (heroId: string, aid: string): RunState => {
  const s = { ...createRun(5, heroId), phase: 'recruit', wave: 6, ancientsEnabled: true } as RunState;
  s.ancients = { points: 0, cost: 1, refresh: 0, combat: 0, picked: aid as AncientId, awakenedWave: 5 } as RunState['ancients'];
  return s;
};
const ALL = Object.entries(ANCIENT_PAIRINGS).flatMap(([h, p]) => Object.keys(p).map((a) => [h, a] as const));
const plain = (t: string): string => t.replace(/\*\*/g, '');

describe('the two-section power tip', () => {
  it('no pairing picked: no parts (the tip stays one block)', () => {
    expect(heroPowerParts({ ...createRun(5, 'flash'), phase: 'recruit' } as RunState)).toBeUndefined();
  });

  it('every pairing splits clean: both sections filled, no template left, no broken punctuation', () => {
    expect(ALL.length).toBeGreaterThan(200);
    for (const [h, a] of ALL) {
      const p = heroPowerParts(paired(h, a))!;
      const all = [p.power, p.ancient, p.limit ?? '', ...p.live].filter(Boolean).join(' | ');
      expect(p.power.trim(), `${h} x ${a}: power`).not.toBe('');
      expect(p.ancient.trim(), `${h} x ${a}: ancient`).not.toBe('');
      expect(all, `${h} x ${a}`).not.toMatch(/[\uE000\uE001{}]| \.|\.\.| {2}|\(\)/);
    }
  });

  it('nothing is lost: every number the combined text prints is still printed somewhere in the tip', () => {
    for (const [h, a] of ALL) {
      const s = paired(h, a);
      const p = heroPowerParts(s)!;
      const shown = plain([p.power, p.rewrites ? '' : p.ancient, p.limit ?? '', ...p.live].join(' '));
      for (const n of plain(heroPowerText(s)).match(/\d+/g) ?? []) expect(shown, `${h} x ${a}: ${n}`).toContain(n);
    }
  });

  it('an Ancient that ADDS an effect: the power keeps its own rule, the limit and live readouts leave the sentence', () => {
    const p = heroPowerParts(paired('flash', 'war'))!;
    expect(p.rewrites).toBe(false);
    expect(p.power).toBe('Claim a copy of the **first** or **last** minion you kill next combat.');
    expect(p.ancient).toBe('**Pummel (400):** get a copy of a random enemy minion. Counts damage dealt by all your minions.');
    expect(p.limit).toBe('Twice per combat');
    expect(p.live).toEqual(['2 left this combat', 'Pummel 0/400']);
  });

  it('an Ancient that REWRITES the power: the top is the power as it now works, the section says what changed', () => {
    const p = heroPowerParts(paired('quillen', 'genesis'))!;
    expect(p.rewrites).toBe(true);
    expect(p.power).toBe('Archive a friendly or shop minion. When **2** are archived, discover a minion of those types.');
    expect(p.ancient).toBe('Archive needs only **2** minions.');
  });

  it('a readout that also states a rate stays in its sentence', () => {
    const p = heroPowerParts(paired('indy', 'bonds'))!;
    expect(p.power).toContain('(+20/+20 for every **Gilded** minion this game: **0** so far)');
    expect(p.live).toEqual([]);
  });

  it('the live readouts are live: Pummel progress moves with damage dealt in the fight', () => {
    const p = heroPowerParts(paired('flash', 'war'), { friendlyDamage: 150 })!;
    expect(p.live).toContain('Pummel 150/400');
  });
});
