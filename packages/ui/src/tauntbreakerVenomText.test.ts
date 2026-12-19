import { describe, it, expect } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { stepProgress } from './cardText';
import { detectCardKeywords } from './detectCardKeywords';

/**
 * Owner changes 2026-10-03, then 2026-12-10 — the LIVE surfaces.
 *  - Tauntbreaker lost its Pummel on 2026-12-10 (owner: "Drop Pummel, keep Ward"), so it has no step-counter badge
 *    and no Pummel pill. Its text still pills Rally, Taunt and Rise.
 *  - Venom's body reads "Execute." so the Execute pill + glossary show.
 */
describe('Tauntbreaker: no Pummel badge any more', () => {
  it('has no step counter at any damage total', () => {
    expect(stepProgress('tauntbreaker', { damageDealt: 0 })).toBeNull();
    expect(stepProgress('tauntbreaker', { damageDealt: 30 })).toBeNull();
  });

  it('pills Rally, Taunt and Rise from its text, and not Pummel', () => {
    const ids = detectCardKeywords(CARD_INDEX['tauntbreaker']!).map((e) => e.id);
    expect(ids).toEqual(expect.arrayContaining(['rally', 'taunt', 'rise']));
    expect(ids).not.toContain('pummel');
  });
});

describe('Venom: the Execute keyword shows', () => {
  it('pills Execute from its body text', () => {
    expect(detectCardKeywords(CARD_INDEX['venom']!).map((e) => e.id)).toContain('execute');
  });
});
