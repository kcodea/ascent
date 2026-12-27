// @vitest-environment jsdom
/** THE CORE'S WORDS (R-CORE-SHEET-01): one line on the card, one sheet beside it, and the Compendium's Shards while Nexus is played. */
import { describe, expect, it } from 'vitest';
import { act } from 'react';
import { CORE_AWAKENINGS, CORE_SHARDS } from '@game/content';
import { createRun } from '@game/sim';
import type { CoreState } from '@game/core';
import { liveCardText } from './instView';
import { coreSheet, coreText } from './heroMinionText';
import { MinionBook } from './MinionBook';
import { mount } from './renderedText.mount';
import { quickTabs } from './quickBook/quickBookModel';
import { QuickBook } from './quickBook/QuickBook';
import { useGame } from './store';

const core = (o: Partial<CoreState> = {}): CoreState => ({ pulse: 3, ticks: 1, shards: {}, awake: [], ...o });

describe('the Core sheet', () => {
  it('adds the same moments together and names the Shards behind them', () => {
    const rows = coreSheet(core({ shards: { shard_ember: 2, shard_inferno: 1, shard_coin: 2 } }), []);
    expect(rows.map((r) => r.title)).toEqual(['Awakening', 'End of Turn', 'Start of Turn', 'Echo']);
    expect(rows[3]).toMatchObject({ text: 'Give your minions **+12/+12**.', gems: [{ id: 'shard_ember', count: 2 }, { id: 'shard_inferno', count: 1 }] });
    expect(rows[0]!.text).toBe('**5 of 6** Shards.');
  });
  it('every Shard shows somewhere on it, and every Awakening leads it', () => {
    const all = Object.fromEntries(CORE_SHARDS.map((x) => [x.id, 1]));
    for (const a of CORE_AWAKENINGS) {
      const rows = coreSheet(core({ shards: all, awake: [a.id] }), ['T', 'DS', 'R']);
      expect(rows[0]).toMatchObject({ title: a.name, wake: true });
      expect(new Set(rows.flatMap((r) => r.gems.map((g) => g.id)))).toEqual(new Set(CORE_SHARDS.map((x) => x.id)));
      expect(rows.length).toBeLessThanOrEqual(7);
      expect(JSON.stringify(rows)).not.toMatch(/—|--|undefined|\{2?P\}/);
    }
  });
  it('prints only the keywords it still has, and the Ancients that change its line', () => {
    expect(coreSheet(core({ shards: { shard_stone: 1, shard_ward: 1 } }), ['DS']).at(-1)!.text).toBe('**Ward**.');
    expect(coreText(core())).toBe('**End of Turn:** left minion **+3** Attack, right minion **+3** Health.');
    expect(coreText(core({ everyMinion: true }))).toContain('every minion to the left');
    expect(coreSheet(core({ ticks: 0, everyTurn: true }), []).find((r) => r.id === 'end')!.text).toContain('**1** turn.');
  });
});

it('a Shard prints what it would give right now', () => {
  const at = (id: string): string => liveCardText(id, { corePulse: 9, tier: 1, golden: false } as never).text;
  expect(at('shard_ember')).toContain('**+9/+9**');
  expect(at('shard_inferno')).toContain('**+18/+18**');
  for (const x of CORE_SHARDS) expect(at(x.id)).not.toMatch(/\{|Pulse/);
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
  it('lists all ten Shards while Nexus is played, and has no such tab for anyone else', () => {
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
