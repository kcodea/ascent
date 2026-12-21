import { describe, expect, it } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { copyCastSpellText } from './cardText';

// R-RECALLER-TEXT-01: Recaller is an Equip minion since 2026-12-11; its live text must not fall back to the old Shout.
describe('Recaller live text (R-RECALLER-TEXT-01)', () => {
  it('names the last Shop spell inside the Equip wording, plain and Gilded', () => {
    expect(copyCastSpellText('d2_recaller', false, { lastThisTurn: 'Growth' })).toBe(
      '**Equip Recollection (1):** get a copy of {{Growth}}, the last **Shop spell** you cast this turn. (Except Tune-Up)');
    expect(copyCastSpellText('d2_recaller', true, { lastThisTurn: 'Growth' })).toBe(
      '**Equip Recollection (1):** get **2** copies of {{Growth}}, the last **Shop spell** you cast this turn. (Except Tune-Up)');
  });
  it('never says Shout, and matches the printed card once the name is taken out', () => {
    const def = CARD_INDEX['d2_recaller']!;
    for (const golden of [false, true]) {
      const live = copyCastSpellText('d2_recaller', golden, { lastThisTurn: 'Growth' })!;
      expect(live).not.toMatch(/Shout/);
      expect(live.replace(/\{\{Growth\}\}, /, '')).toBe(golden ? def.goldenText : def.text);
    }
  });
  it('prints the rule (no name) before any cast and when the last spell is Tune-Up, which it never copies', () => {
    expect(copyCastSpellText('d2_recaller', false, {})).toBeNull();
    expect(copyCastSpellText('d2_recaller', false, { lastThisTurn: 'Tune-Up' })).toBeNull();
  });
});
