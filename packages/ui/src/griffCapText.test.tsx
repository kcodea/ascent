// @vitest-environment jsdom
/**
 * GRIFF'S CAP, PRINTED (owner 2026-12-04: "if the player has a griff rune or something that allows a card to be summoned
 * twice per combat, let the text then say (Twice per combat)"; R-GRIFF-TEXT-01).
 *
 * The printed "(Once per combat)" reads "(Twice per combat)" under Griff's Nest, on the Shop / board / hand chain
 * (`liveCardText` / `instView`) AND in combat (`Unit`). The number comes from `handSummonOnDeathCap`, the very function
 * combat caps on.
 */
import { describe, expect, it, afterEach } from 'vitest';
import { act } from 'react';
import { handSummonOnDeathCap } from '@game/core';
import { CARD_INDEX } from '@game/content';
import { createRun, type BoardCard, type RunState } from '@game/sim';
import { Unit } from './Unit';
import { liveBoardView, liveCardText } from './instView';
import { handSummonCapText, perCombatWord, runeRewrittenText } from './cardText';
import { useGame } from './store';
import { descTextOf, mount, plainOf } from './renderedText.mount';

const base = { tier: 6, golden: false, spellBonus: 0, spellBonusH: 0, frontToBackBonus: 0, spellsThisTurn: 0, spellsCast: 0, deathrattlesTriggered: 0, undeadBuyAtk: 0, soulsmanGold: 0 };
const GRIFF = CARD_INDEX['b2_griff']!;
const ONCE = 'When a different friendly **Beast** dies in combat, summon this from hand. (Once per combat)';
const TWICE = 'When a different friendly **Beast** dies in combat, summon this from hand. ({{Twice per combat}})';

const griffCard: BoardCard = { uid: 'g', cardId: 'b2_griff', tribe: 'beast', attack: 3, health: 3, keywords: [], golden: false };
const runWith = (nest: boolean): RunState => {
  const r = createRun(3, 'warden', 'ascent', undefined, 'set5');
  return { ...r, questFlags: { ...(r.questFlags ?? {}), ...(nest ? { runeGriffsNest: true } : {}) } } as RunState;
};

describe('the helper', () => {
  it('Once by default, Twice with the Nest, and the word is the shared cap', () => {
    expect(GRIFF.text).toBe(ONCE);
    expect(handSummonCapText('b2_griff', GRIFF.text, false)).toBe(ONCE);
    expect(handSummonCapText('b2_griff', GRIFF.text, true)).toBe(TWICE);
    const p = GRIFF.effects.find((e) => e.do === 'handSummonOnTribeDeath')!.params;
    expect(perCombatWord(handSummonOnDeathCap(p, true))).toBe('Twice');
    expect([perCombatWord(1), perCombatWord(2), perCombatWord(3)]).toEqual(['Once', 'Twice', '3 times']);
  });
  it('every other card is untouched, and the Nest composes with the other rune rewrites', () => {
    expect(handSummonCapText('b2_kong', CARD_INDEX['b2_kong']!.text, true)).toBe(CARD_INDEX['b2_kong']!.text);
    const brill = CARD_INDEX['dw_brill']!;
    expect(runeRewrittenText('dw_brill', brill.text, { highKing: true, griffsNest: true })).toBe(runeRewrittenText('dw_brill', brill.text, { highKing: true }));
  });
});

describe('the Shop / board / hand chain (liveCardText)', () => {
  it('reads Once, and Twice under the Nest, on both variants', () => {
    expect(liveCardText('b2_griff', base).text).toBe(ONCE);
    expect(liveCardText('b2_griff', { ...base, runeFlags: { griffsNest: true } }).text).toBe(TWICE);
    expect(liveCardText('b2_griff', { ...base, golden: true, runeFlags: { griffsNest: true } }).goldenText).toBe(TWICE.replace('from hand.', 'from hand with double stats.')); // Gilded: double stats (owner 2026-12-15)
  });
  it('a hand / board Griff reads the run (liveBoardView)', () => {
    expect(liveBoardView(griffCard, runWith(false)).text).toBe(ONCE);
    expect(liveBoardView(griffCard, runWith(true)).text).toBe(TWICE);
  });
});

describe('the combat chain (Unit)', () => {
  const m = mount(<div />);
  afterEach(() => { m.render(<div />); });
  const unit = {
    uid: 'u-griff', cardId: 'b2_griff', name: GRIFF.name, tribe: GRIFF.tribe, attack: 3, health: 3,
    keywords: [], divineShield: false, alive: true, golden: false, summonBonus: 0, baseAttack: 3, baseHealth: 3,
  };
  it('a Griff in combat reads Once, and Twice when the run owns the Nest', () => {
    act(() => { useGame.setState({ run: runWith(false), compactCards: false }); });
    m.render(<Unit u={unit} side="you" />);
    expect(descTextOf(m.container)).toBe(plainOf(ONCE));
    act(() => { useGame.setState({ run: runWith(true), compactCards: false }); });
    m.render(<Unit u={{ ...unit }} side="you" />);
    expect(descTextOf(m.container)).toBe(plainOf(TWICE));
  });
});
