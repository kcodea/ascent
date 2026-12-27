// @vitest-environment jsdom
/**
 * R-INSPECT-REFS-01 (owner 2026-12-23: "there are a lot of rune rewards and minions on mobile that provide other cards or
 * spells, and it does not show the preview of that card"): touch has no hover, so the enlarged view shows the cards a card
 * names, at what you would get now.
 */
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { ALL_CARDS, CARD_INDEX, EPIC_RUNES, RUNES, RUNE_INDEX } from '@game/content';
import { ALE_IDS } from '@game/core';
import { createRun, type RunState } from '@game/sim';
import type { CardView } from './Card';
import { relatedCardIds } from './cardRefs';
import { Inspect } from './Inspect';
import './Recruit'; // hands refViews its live builders, as the game does
import { cardRefViews, runeRefViews, settleRefPool } from './refViews';
import { mount } from './renderedText.mount';
import { useGame } from './store';
import * as touchUiModule from './touchUi';

const run = (x: Partial<RunState> = {}): RunState => ({ ...createRun(7), impBuff: { attack: 6, health: 7 }, ...x }) as RunState;
const view = (id: string, x: Partial<CardView> = {}): CardView => {
  const c = CARD_INDEX[id]!;
  return { name: c.name, cardId: id, tribe: c.tribe, attack: c.attack, health: c.health, keywords: [], text: c.text, ...x } as CardView;
};
const ids = (v: readonly CardView[]): (string | undefined)[] => v.map((c) => c.cardId);

describe('the cards a card or rune names (R-INSPECT-REFS-01)', () => {
  it('fills the gaps the 2026-12-23 sweep found', () => {
    expect(relatedCardIds('k3_porkbelly')).toContain('gemheart-shard');
    expect(relatedCardIds('s6_dm_angie')).toEqual(['impscrap']);
    expect(relatedCardIds('n2_tripleseeker')).toEqual(['discoverspell']);
    expect(relatedCardIds('decoysigil')).toEqual(['trainingdummy']);
    expect(ids(runeRefViews(RUNE_INDEX['rune_gem_crypt']!))).toEqual(['ruby']);
  });

  it('every rune that talks about Ales shows one Ale; every rune that talks about Rubies shows a Ruby', () => {
    const bare: string[] = [];
    for (const r of [...RUNES, ...EPIC_RUNES]) {
      const shown = ids(runeRefViews(r));
      if (/\bAles?\b/.test(r.text) && !shown.some((id) => ALE_IDS.includes(id!))) bare.push(`${r.id}: Ale`);
      if (/\bRub(y|ies)\b/.test(r.text) && !shown.some((id) => CARD_INDEX[id!]?.ruby)) bare.push(`${r.id}: Ruby`);
    }
    expect(bare).toEqual([]);
    expect(runeRefViews(RUNE_INDEX['rune_first_round']!)).toHaveLength(1);
  });

  it('yours prints what you would get now; without a run it prints the card as printed', () => {
    const imp = CARD_INDEX['impscrap']!;
    const [live] = cardRefViews(view('s6_dm_angie'), run());
    expect([live!.attack, live!.health]).toEqual([imp.attack + 6, imp.health + 7]);
    const [printed] = cardRefViews(view('s6_dm_angie'));
    expect([printed!.attack, printed!.health]).toEqual([imp.attack, imp.health]);
    const brood = runeRefViews(RUNE_INDEX['rune_brood']!, run()).find((c) => c.cardId === 'impscrap')!;
    expect([brood.attack, brood.health]).toEqual([imp.attack + 6, imp.health + 7]);
  });

  it('a Gemheart Golem is sized by the Rubies on the minion that summons it, doubled when Gilded', () => {
    const buffs = [{ source: 'Ruby', attack: 5, health: 4, count: 3 }];
    const golem = (golden: boolean): CardView => cardRefViews(view('k3_porkbelly', { buffs, golden })).find((c) => c.cardId === 'gemheart-shard')!;
    expect([golem(false).attack, golem(false).health]).toEqual([6, 5]);
    expect([golem(true).attack, golem(true).health]).toEqual([12, 10]);
  });

  it('a Triple Reward reads as a spell, never a 0/1 minion', () => {
    expect(cardRefViews(view('n2_tripleseeker'))[0]!.spell).toBe(true);
  });

  it('a pool shows one of its cards beside the fixed ones', () => {
    const pool = ALE_IDS.map((id) => view(id, { refPick: true }));
    expect(settleRefPool([view('ruby'), ...pool])).toHaveLength(2);
  });

  it('no card names more than the enlarged view has room for (three)', () => {
    expect(ALL_CARDS.filter((c) => cardRefViews({ cardId: c.id }).length > 3).map((c) => c.id)).toEqual([]);
  });
});

describe('the enlarged view', () => {
  const m = mount(null);
  const touch = (on: boolean): void => { vi.spyOn(touchUiModule, 'touchUi').mockReturnValue(touchUiModule.touchUiState(on, { s: 0.45 }, null, 874, 402)); };
  afterEach(() => { act(() => useGame.setState({ inspect: null, inspectFrom: null })); vi.restoreAllMocks(); });
  afterAll(() => m.unmount());
  const shown = (): number => document.querySelectorAll('.inspect-ref').length;

  it('shows the named cards on touch, and nothing new for a mouse', () => {
    m.render(<Inspect />);
    touch(true);
    act(() => useGame.getState().inspectCard(view('s6_dm_angie')));
    expect(shown()).toBe(1);
    act(() => useGame.getState().clearInspect());
    touch(false);
    act(() => useGame.getState().inspectCard(view('s6_dm_angie')));
    expect(shown()).toBe(0);
  });

  it('uses the previews of the card it was opened from', () => {
    m.render(<Inspect />);
    touch(true);
    act(() => useGame.getState().inspectCard(view('s6_dm_angie'), { refs: [view('impscrap', { attack: 41 }), view('ruby')] }));
    expect(shown()).toBe(2);
    expect(document.querySelector('.inspect-ref')!.textContent).toContain('41');
  });
});
