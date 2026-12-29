// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EQUIPMENT_FX_ANCHOR, HERO_FX_ANCHOR, runeFxAnchor } from '@game/sim';

const hand = vi.hoisted(() => ({ fire: vi.fn(), float: vi.fn() }));
vi.mock('../handBuffFx', async (real) => ({ ...(await real<typeof import('../handBuffFx')>()), fireHandBuffOnHandSpells: hand.fire }));
vi.mock('../spellPowerFxConfig', async (real) => ({ ...(await real<typeof import('../spellPowerFxConfig')>()), floatSpellPowerNumber: hand.float }));

import { fireSpellBuff } from './spellBuffFx';
import { OUTLINE } from './spellEdgeNumber';
import { spellBuffSourceEl } from './spellEdgeSource';
import { grantsIn, movedBy, spellValue } from './spellEdgeValue';

const HAND = [{ uid: 's1', cardId: 'growth' }];

/** R-SPELL-EDGE-FIRE-01: one effect for every spell buff, starting on whatever raised it. */
describe('the number that stands on a spell', () => {
  it('reads every grant a text prints, in order', () => {
    expect(grantsIn('Give a minion +2/+3 and your Beasts +4 Health.')).toEqual([{ attack: 2, health: 3 }, { health: 4 }]);
  });
  it('a spell that grows is found; one that prints no growing stats is not', () => {
    expect(movedBy('growth', { attack: 1, health: 1 })).toBeGreaterThanOrEqual(0);
    expect(movedBy('lasso', { attack: 1, health: 1 })).toBe(-1);
  });
  it('shows what the card says now, gain included', () => {
    expect(spellValue('growth', 'Give a minion +5/+6.', { attack: 1, health: 1 })).toEqual({ attack: 5, health: 6 });
  });
  it('falls back to the gain when the text has no number to show', () => {
    expect(spellValue('lasso', 'Steal a minion.', { attack: 2, health: 1 })).toEqual({ attack: 2, health: 1 });
  });
});

describe('how the number looks', () => {
  it('its outline is thin: the stroke is under a sixth of its size', () => { expect(OUTLINE).toBeLessThan(1 / 6); });
});

describe('where it starts', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div class="card" data-uid="m1"></div><div class="statusbar"><div class="heropanel"><button class="heropowerbtn" id="hero"></button></div>'
      + '<div class="heropanel equipslot"><button class="heropowerbtn" id="equip"></button></div></div><div data-zone="tavern"></div>';
  });
  it('a card, the hero power and the Equipment each have their own element', () => {
    expect(spellBuffSourceEl('m1')?.dataset.uid).toBe('m1');
    expect(spellBuffSourceEl(HERO_FX_ANCHOR)?.id).toBe('hero');
    expect(spellBuffSourceEl(EQUIPMENT_FX_ANCHOR)?.id).toBe('equip');
  });
  it('is null, never a guess, for something not on screen', () => {
    for (const by of ['gone', runeFxAnchor('rune_not_held'), undefined]) expect(spellBuffSourceEl(by)).toBeNull();
  });
});

describe('where Edge Fire cannot be drawn', () => {
  beforeEach(() => { hand.fire.mockClear(); hand.float.mockClear(); document.body.innerHTML = '<div class="card" data-uid="m1"></div>'; });
  it('the gain still floats over its source and the held spells still pop', () => {
    fireSpellBuff({ attack: 2, health: 1 }, { hand: HAND, by: 'm1' });
    expect(hand.float).toHaveBeenCalledWith(expect.any(Number), expect.any(Number), 2, 1);
    expect(hand.fire).toHaveBeenCalledWith(HAND);
  });
  it('a skipped fight plays nothing', () => {
    fireSpellBuff({ attack: 2, health: 1 }, { hand: HAND, by: 'm1', speed: 40 });
    expect(hand.float).not.toHaveBeenCalled();
    expect(hand.fire).not.toHaveBeenCalled();
  });
});
