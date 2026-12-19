import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { CARD_INDEX } from '@game/content';
import { damageMeterOf } from '@game/core';
import { HitMarks, QuestPlate, StepDiamonds, hitMarksModel, stepDiamondsModel } from './StepCounters';
import { stepProgress } from './cardText';
import { cardViewEqual } from './cardViewEqual';
import type { CardView } from './Card';

describe('the counter looks (R-TEXT-COUNTER-LOOKS-01)', () => {
  it('Pummel: five hit marks fill in order and the number is the damage left', () => {
    const m = hitMarksModel(6, 15);
    expect(m.left).toBe(9);
    expect(m.fills).toEqual([1, 1, 0, 0, 0]);
    expect(hitMarksModel(20, 40).fills).toEqual([1, 1, 0.5, 0, 0]);
    expect(hitMarksModel(0, 6)).toMatchObject({ left: 6, fills: [0, 0, 0, 0, 0] });
    const html = renderToStaticMarkup(<HitMarks have={6} need={15} name="Kobe" />);
    expect(html).toContain('cplate hitmarks');
    expect(html).toContain('Kobe: 9 more damage to deal, 6 of 15 dealt');
    expect(html.match(/hm-mark/g)).toHaveLength(5);
    expect(html).toMatch(/hm-num[^>]*>9</);
  });

  it('Quest: the parchment plate fills from the left and reads have / need', () => {
    const html = renderToStaticMarkup(<QuestPlate have={4} need={7} name="Hibernator" />);
    expect(html).toContain('cplate questplate"');
    expect(html).toContain('Hibernator: Quest progress 4 of 7');
    expect(html).toContain(`scaleX(${4 / 7})`);
    expect(html).toMatch(/qp-num[^>]*>4<small>\/7<\/small>/);
    const done = renderToStaticMarkup(<QuestPlate have={7} need={7} done />);
    expect(done).toContain('questplate fired');
    expect(done).toContain('scaleX(1)');
  });

  it('diamonds: five at most, lit in proportion', () => {
    expect(stepDiamondsModel(3, 5)).toMatchObject({ pips: 5, lit: 3, left: 2, near: false });
    expect(stepDiamondsModel(1, 3)).toMatchObject({ pips: 3, lit: 1, left: 2 });
    expect(stepDiamondsModel(18, 40)).toMatchObject({ pips: 5, lit: 2, left: 22 });
    expect(stepDiamondsModel(0, 4)).toMatchObject({ lit: 0, left: 4 });
  });

  it('diamonds: the rim is ready when the next one finishes it, and a full meter at rest is the reset', () => {
    expect(stepDiamondsModel(4, 5).near).toBe(true);
    expect(stepDiamondsModel(39, 40).near).toBe(true);
    expect(stepDiamondsModel(0, 1).near).toBe(false); // every single one fires it: nothing to warn about
    expect(stepDiamondsModel(5, 5)).toMatchObject({ rest: 0, lit: 0, left: 5, near: false });
    const html = renderToStaticMarkup(<StepDiamonds have={4} need={5} name="Derenor" />);
    expect(html).toContain('cplate stepdia ready');
    expect(html).toContain('Derenor: 1 to go, 4 of 5');
    expect(html.match(/sd-pip on/g)).toHaveLength(4);
    expect(html.replace(/<[^>]*>/g, '')).toBe(''); // the nodes only, never a printed number (owner 2026-12-18)
  });

  it('every Pummel card is flagged for hit marks, and nothing else is', () => {
    const all = Object.values(CARD_INDEX);
    const pummel = all.filter((d) => damageMeterOf(d) && !d.quest);
    expect(pummel.length).toBeGreaterThan(0);
    for (const d of pummel) expect(stepProgress(d.id, { damageDealt: 3 })?.pummel, d.id).toBe(true);
    for (const d of all.filter((x) => !damageMeterOf(x))) {
      expect(stepProgress(d.id, { eotTick: 1, goldTick: 1, buyTick: 1, playTick: 1, soldProgress: 1, orbitTick: 1, rubyCastTick: 1, shoutTick: 1, goldSpentTurn: 1 })?.pummel, d.id).toBeUndefined();
    }
  });

  it('a card view that gains or loses the Pummel flag is a different view', () => {
    const a = { stepProgress: { current: 1, total: 6 } } as CardView;
    const b = { stepProgress: { current: 1, total: 6, pummel: true } } as CardView;
    expect(cardViewEqual(a, b)).toBe(false);
  });
});
