// @vitest-environment jsdom
/** THE CORE'S WORDS (R-CORE-SHEET-01): one line on the card, one sheet beside it, and the Compendium's Shards while Nexus is played. */
import { describe, expect, it } from 'vitest';
import { act } from 'react';
import { CORE_AWAKENINGS, CORE_SHARDS } from '@game/content';
import { createRun } from '@game/sim';
import type { CoreState } from '@game/core';
import { liveCardText } from './instView';
import { coreSheet, coreText } from './heroMinionText';
import { Card } from './Card';
import { MinionBook } from './MinionBook';
import { mount } from './renderedText.mount';
import { quickTabs } from './quickBook/quickBookModel';
import { QuickBook } from './quickBook/QuickBook';
import { useGame } from './store';

const core = (o: Partial<CoreState> = {}): CoreState => ({ pulse: 3, shards: {}, given: {}, bought: 0, awake: [], ...o });

describe('the Core sheet', () => {
  it('adds the same moments together and names the Shards behind them', () => {
    const rows = coreSheet(core({ shards: { shard_ember: 2, shard_stone: 1, shard_giant: 2 }, given: { shard_ember: 12, shard_stone: 3, shard_giant: 20 } }), []);
    expect(rows.map((r) => r.title)).toEqual(['Awakening', 'End of Turn', 'Echo', 'Always']);
    expect(rows[2]).toMatchObject({ text: 'Give your minions **+12/+12**.', gems: [{ id: 'shard_ember', count: 2 }] });
    expect(rows[3]).toMatchObject({ text: '**+23/+23**.', gems: [{ id: 'shard_stone', count: 1 }, { id: 'shard_giant', count: 2 }] });
    expect(rows[0]!.text).toBe('**5 of 6** Shards.');
  });
  it('every Shard shows somewhere on it, and every Awakening leads it', () => {
    for (const a of CORE_AWAKENINGS) { // a run only ever meets the first five and its own Awakening's
      const mine = CORE_SHARDS.filter((x) => !x.awake || x.awake === a.id).map((x) => x.id);
      const rows = coreSheet(core({ shards: Object.fromEntries(mine.map((id) => [id, 1])), given: Object.fromEntries(mine.map((id) => [id, 4])), awake: [a.id] }), ['T', 'DS', 'RB']);
      expect(rows[0]).toMatchObject({ title: a.name, wake: true });
      expect(new Set(rows.flatMap((r) => r.gems.map((g) => g.id)))).toEqual(new Set(mine));
      expect(rows.length).toBeLessThanOrEqual(6);
      expect(JSON.stringify(rows)).not.toMatch(/—|--|undefined|NaN|\{P\}/);
    }
  });
  it('prints only the keywords it still has, the Ancient that changes its line, and how far off an Awakening is', () => {
    expect(coreSheet(core(), ['DS', 'RB']).at(-1)!.text).toBe('**Ward**, **Rebirth**.');
    expect(coreText(core())).toBe('**End of Turn:** minions to the left get **+3** Attack, to the right **+3** Health.');
    expect(coreText(core({ everyMinion: true }))).toBe('**End of Turn:** give your minions **+3/+3**.');
    const wake = (id: string, over: Partial<CoreState> = {}): string => coreSheet(core({ awake: [id], ...over }), [])[0]!.text;
    expect(wake('spellbound')).toContain('(**2** to go.)'); expect(wake('spellbound', { cast: 1 })).toContain('(**1** to go.)');
    expect(wake('hungry', { sold: 2 })).toContain('(**1** to go.)'); expect(wake('frothing', { spent: 4 })).toContain('(**6 Gold** to go.)');
  });
});

it('a Shard prints the number your Shop Tier gives it, and Surge the Shards bought', () => {
  const at = (id: string, tier: number, shardsBought = 0): string => liveCardText(id, { shardsBought, tier, golden: false } as never).text;
  expect(at('shard_ember', 1)).toContain('**+1/+1**'); expect(at('shard_ember', 6)).toContain('**+10/+10**');
  expect(at('shard_surge', 4, 7)).toContain('**+16/+16**');
  for (const x of CORE_SHARDS) for (const t of [1, 3, 6, 7]) expect(at(x.id, t)).not.toMatch(/\{|undefined/);
});

describe('the Shard sockets', () => {
  it('are on the Core on the table, and not on its hover or inspect card', () => {
    const view = { cardId: 'nexuscore', name: 'Core', tribe: 'neutral' as const, attack: 0, health: 2, keywords: [], text: '', tier: 1, core: core({ shards: { shard_ember: 2 }, given: { shard_ember: 4 } }) };
    const sockets = (plated: boolean): number => { const m = mount(<Card card={view as never} plated={plated} />); const n = m.container.querySelectorAll('.cshard').length; m.unmount(); return n; };
    expect([sockets(false), sockets(true)]).toEqual([6, 0]);
  });
});

describe('the Compendium', () => {
  const open = (hero: string): string[] => {
    const prev = { run: useGame.getState().run, showTitle: useGame.getState().showTitle };
    useGame.setState({ run: createRun(7, hero), showTitle: false });
    const m = mount(<MinionBook />);
    const tab = m.container.querySelector<HTMLElement>('.book-rail .book-cat[aria-label="Shards"]');
    act(() => { tab?.click(); });
    const names = tab ? [...m.container.querySelectorAll('.book-grid .book-cell .cn')].map((n) => n.textContent ?? '') : [];
    m.unmount(); useGame.setState(prev);
    return names;
  };
  it('lists every Shard while Nexus is played, and has no such tab for anyone else', () => {
    expect(open('nexus').sort()).toEqual(CORE_SHARDS.map((x) => x.name).sort());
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
