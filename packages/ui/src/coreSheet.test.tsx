// @vitest-environment jsdom
/** THE CORE'S WORDS (R-CORE-SHEET-01): its End of Turn and Awakening on the card, each Shard's gift on its socket, and the Compendium's Shards while Nexus is played. */
import { describe, expect, it } from 'vitest';
import { act } from 'react';
import { CORE_AWAKENINGS, CORE_BOOK_CARDS, CORE_SHARDS } from '@game/content';
import { createRun } from '@game/sim';
import type { CoreState } from '@game/core';
import { liveCardText } from './instView';
import { coreText, socketTip } from './heroMinionText';
import { stepProgress } from './cardText';
import { Card } from './Card';
import { Unit } from './Unit';
import type { UnitFrame } from './useCombatReplay';
import { KeywordDefs } from './KeywordDefs';
import { PhCompendium } from './partyHome/pages/PhCompendium';
import { mount } from './renderedText.mount';
import { quickTabs } from './quickBook/quickBookModel';
import { QuickBook } from './quickBook/QuickBook';
import { useGame } from './store';

const core = (o: Partial<CoreState> = {}): CoreState => ({ pulse: 3, shards: {}, given: {}, bought: 0, awake: [], ...o });

describe('what the Core says', () => {
  it('a socket says what all the Shards of its kind give, and an empty one how far off the Awakening is', () => {
    const c = core({ shards: { shard_ember: 2, shard_stone: 1 }, given: { shard_ember: 12, shard_stone: 3 } });
    expect(socketTip('shard_ember', c)).toEqual({ title: '2 Ember Shards', text: '**Echo:** give your minions **+12/+12**.' });
    const far = core({ shards: { shard_ember: 1, shard_boundless: 2 }, given: { shard_ember: 8, shard_boundless: 7 }, awake: ['boundless'] });
    expect(socketTip('shard_ember', far)!.text).toBe('**Echo:** give friendly and summoned minions **+8/+8**.');
    expect(socketTip('shard_boundless', far)!.text).toBe('**Echo and Rally:** give friendly and summoned minions **+7/+7**.');
    expect(socketTip('shard_stone', c)!.title).toBe('Stone Shard');
    expect(socketTip('', c)!.text).toBe('**3** more Shards and the Core awakens.');
    for (const d of CORE_SHARDS) {
      const t = socketTip(d.id, core({ shards: { [d.id]: 2 }, given: { [d.id]: 7 } }))!;
      expect(t.title).toBe(`2 ${d.name}s`); expect(t.text).not.toMatch(/—|--|undefined|NaN|\{/); expect(t.text).toMatch(/7|2/);
    }
  });
  it('the card prints its End of Turn, then its Awakening', () => {
    expect(coreText(core())).toBe('**End of Turn:** minions to the left get **+3** Attack, to the right **+3** Health.');
    expect(coreText(core({ everyMinion: true }))).toBe('**End of Turn:** give your minions **+3/+3**.');
    for (const a of CORE_AWAKENINGS) { const t = coreText(core({ awake: [a.id] })); expect(t).toContain(a.text.replace(/\{P\}/g, '3')); expect(t).not.toMatch(/\{P\}/); }
  });
  it('an Awakening that counts something has a counter, and nothing else does', () => {
    const at = (id?: string): unknown => stepProgress('nexuscore', { core: core({ awake: id ? [id] : [], spent: 4, sold: 2, cast: 1 }) });
    expect([at('frothing'), at('hungry'), at('spellbound')]).toEqual([{ current: 4, total: 10, gold: true }, { current: 2, total: 3 }, { current: 1, total: 2 }]);
    expect([at(), at('mirror'), at('twin'), at('giant'), at('resonant'), at('tampered')]).toEqual([null, null, null, null, null, null]);
  });
  it('has no window beside it', () => {
    const m = mount(<KeywordDefs card={{ keywords: ['T', 'DS'], text: '**End of Turn:** x', core: core() } as never} />);
    expect(m.container.innerHTML).toBe(''); m.unmount();
  });
});

it('a Shard prints the number your Shop Tier gives it, and Surge the Shards bought', () => {
  const at = (id: string, tier: number, shardsBought = 0): string => liveCardText(id, { shardsBought, tier, golden: false } as never).text;
  expect(at('shard_ember', 1)).toContain('**+1/+1**'); expect(at('shard_ember', 6)).toContain('**+10/+10**');
  expect(at('shard_surge', 4, 7)).toContain('**+32/+32**');
  for (const x of CORE_SHARDS) for (const t of [1, 3, 6, 7]) expect(at(x.id, t)).not.toMatch(/\{|undefined/);
});

describe('the Shard sockets', () => {
  it('are on the Core on the table, and not on its hover or inspect card', () => {
    const view = { cardId: 'nexuscore', name: 'Core', tribe: 'neutral' as const, attack: 0, health: 2, keywords: [], text: '', tier: 1, core: core({ shards: { shard_ember: 2 }, given: { shard_ember: 4 } }) };
    const sockets = (plated: boolean): number => { const m = mount(<Card card={view as never} plated={plated} />); const n = m.container.querySelectorAll('.cshard').length; m.unmount(); return n; };
    expect([sockets(false), sockets(true)]).toEqual([6, 0]);
  });
  it('are not drawn under the Core in a fight, on either side, before or after its Awakening', () => {
    for (const side of ['you', 'foe'] as const) for (const awake of [[], ['frothing']]) {
      const u = { uid: 'k', cardId: 'nexuscore', name: 'Core', tribe: 'neutral', attack: 1, health: 5, maxHealth: 5, baseAttack: 1, baseHealth: 5, keywords: [], golden: false, alive: true, core: core({ shards: { shard_ember: 2 }, given: { shard_ember: 4 }, awake }) } as unknown as UnitFrame;
      const m = mount(<Unit u={u} side={side} />);
      expect(m.container.querySelector('.card')).not.toBeNull();
      expect(m.container.querySelectorAll('.coreshards, .cshard'), `${side} ${awake}`).toHaveLength(0);
      m.unmount();
    }
  });
  it('open their own tip under the pointer and close it as it leaves', () => {
    const view = { cardId: 'nexuscore', name: 'Core', tribe: 'neutral' as const, attack: 0, health: 2, keywords: [], text: '', tier: 1, core: core({ shards: { shard_ember: 2 }, given: { shard_ember: 4 } }) };
    const m = mount(<Card card={view as never} />), one = m.container.querySelector('.cshard')!, tip = (): string => document.querySelector('.cshard-pop')?.textContent ?? '';
    act(() => { one.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })); });
    expect(tip()).toContain('Echo: give your minions +4/+4');
    act(() => { one.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, relatedTarget: document.body })); });
    expect(tip()).toBe(''); m.unmount();
  });
});

describe('the Compendium', () => {
  const open = (hero: string): string[] => {
    const prev = { run: useGame.getState().run, showTitle: useGame.getState().showTitle };
    useGame.setState({ run: createRun(7, hero), showTitle: false });
    const m = mount(<PhCompendium />);
    const tab = m.container.querySelector<HTMLElement>('.book-rail .book-cat[aria-label="Shards"]');
    act(() => { tab?.click(); });
    const names = tab ? [...m.container.querySelectorAll('.book-grid .book-cell .cn')].map((n) => n.textContent ?? '') : [];
    m.unmount(); useGame.setState(prev);
    return names;
  };
  it('lists every Shard and her two spells while Nexus is played, and has no such tab for anyone else', () => {
    expect(open('nexus').sort()).toEqual(CORE_BOOK_CARDS.map((x) => x.name).sort());
    expect(open('tobin')).toEqual([]);
  });
  it('so does the one that opens during a run', () => {
    const has = (hero: string): boolean => {
      const prev = { run: useGame.getState().run, showTitle: useGame.getState().showTitle, heroChoices: useGame.getState().heroChoices };
      useGame.setState({ run: createRun(7, hero), showTitle: false, heroChoices: null });
      const m = mount(<QuickBook />);
      const out = [...m.container.querySelectorAll('.qb-tab')].some((b) => b.textContent === 'Shards');
      m.unmount(); useGame.setState(prev);
      return out;
    };
    expect([has('nexus'), has('tobin')]).toEqual([true, false]);
    expect(quickTabs(['beast'], null).some((t) => t.id === 'shards')).toBe(false);
  });
});
