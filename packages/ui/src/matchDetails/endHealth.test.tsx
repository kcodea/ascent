/**
 * @vitest-environment jsdom
 *
 * R-RESULTS-END-HEALTH-01 (owner 2026-12-03): the game page shows the record owner's Health and Armor at the end.
 */
import type React from 'react';
import { describe, expect, it } from 'vitest';
import type { MatchDetails } from '@game/sim';
import { endHealthFacts } from './endHealth';
import { mount } from '../renderedText.mount';

const render = (n: React.ReactNode): { container: HTMLElement } => { const m = mount(n); const c = m.container; return { container: c }; };

const rec = (health: number, armor: number): MatchDetails => ({
  v: 1, endRound: 16, placement: 1, eliminated: false,
  seats: [
    { id: 'a', name: 'Foe', heroId: 'flint', health: 9, armor: 4, board: null },
    { id: 'me', name: 'Orangez', heroId: 'flint', self: true, health, armor, board: null },
  ],
} as unknown as MatchDetails);

describe('end of game Health (R-RESULTS-END-HEALTH-01)', () => {
  it('shows the own seat\'s Health and Armor, not another seat\'s', () => {
    const [f] = endHealthFacts(rec(23, 5));
    expect(f!.label).toBe('Final Health');
    expect(render(<>{f!.value}</>).container.textContent).toBe('235');
    expect(f!.tip).toBe('23 Health and 5 Armor at the end of the game');
  });
  it('leaves Armor out when there is none, and shows 0 for a knocked-out player', () => {
    const [f] = endHealthFacts(rec(0, 0));
    const c = render(<>{f!.value}</>).container;
    expect(c.textContent).toBe('0');
    expect(c.querySelectorAll('svg').length).toBe(1);
  });
  it('shows nothing without a record or an own seat', () => {
    expect(endHealthFacts(null)).toEqual([]);
    expect(endHealthFacts({ ...rec(1, 0), seats: [] })).toEqual([]);
  });
});
