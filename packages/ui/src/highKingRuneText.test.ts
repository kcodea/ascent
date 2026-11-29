/** RUNE OF THE HIGH KING (owner 2026-11-29): a Brill prints its live 8 Gold threshold while the rune is held. */
import { describe, expect, it } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { runeRewrittenText } from './cardText';

describe('Dwarf King, Brill under the High King rune', () => {
  const brill = CARD_INDEX['dw_brill']!;
  it('prints 8 Gold with the rune, on the plain and the Gilded text', () => {
    expect(runeRewrittenText('dw_brill', brill.text, { highKing: true })).toBe('Every {{8 Gold}} spent, get a random **Dwarf**.');
    expect(runeRewrittenText('dw_brill', brill.goldenText!, { highKing: true }, true)).toContain('{{8 Gold}} spent');
  });
  it('prints the printed 10 without it, and Deep Bond does not touch Brill', () => {
    expect(runeRewrittenText('dw_brill', brill.text, {})).toBe(brill.text);
    expect(runeRewrittenText('dw_brill', brill.text, { deepBond: true })).toBe(brill.text);
  });
});
