// @vitest-environment jsdom
/** R-MEDALLION-ORDER-01: where two badges touch, the higher milestone is drawn on top. */
import { readFileSync } from 'node:fs';
import { act, createElement, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it } from 'vitest';
import { badgeLevels, useBadgeOrder } from './badgeOrder';

/** On top = a higher layer, or the same layer and later in the row. */
const wrong = (row: { atk: number; hp: number }[]): number => {
  const z = badgeLevels(row);
  return row.slice(1).filter((r, i) => (row[i]!.hp > r.atk && z[i]! <= z[i + 1]!) || (r.atk > row[i]!.hp && z[i + 1]! < z[i]!)).length;
};

describe('the higher milestone is on top', () => {
  it('indigo over magenta, both ways round', () => {
    expect(badgeLevels([{ atk: 1, hp: 5 }, { atk: 4, hp: 1 }])).toEqual([1, 0]);
    expect(badgeLevels([{ atk: 1, hp: 4 }, { atk: 5, hp: 1 }])).toEqual([0, 0]); // the later card is already on top
  });
  it('every touching pair in a full row is right at once, for every pattern, and stays under a minion that is attacking', () => {
    for (let bits = 0; bits < 3 ** 6; bits++) {
      const row = Array.from({ length: 7 }, () => ({ atk: 3, hp: 3 }));
      for (let i = 0, b = bits; i < 6; i++, b = Math.floor(b / 3)) row[i]!.hp = 2 + (b % 3);
      expect(wrong(row), String(bits)).toBe(0);
      expect(Math.max(...badgeLevels(row)) + 1).toBeLessThan(8);
    }
  });
  it('follows the badges on screen: a milestone reached, a card leaving', async () => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    const host = document.createElement('div');
    const card = (k: string, atk: number, hp: number) => createElement('div', { key: k, className: 'card' },
      createElement('span', { className: 'badge atk', 'data-milestone': atk }), createElement('span', { className: 'badge hp', 'data-milestone': hp }));
    const Row = ({ hp, two }: { hp: number; two: boolean }) => {
      const ref = useRef<HTMLDivElement>(null);
      useBadgeOrder(ref);
      return createElement('div', { ref }, card('a', 1, hp), two ? card('b', 4, 1) : null);
    };
    const root = createRoot(host);
    const z = (): (string | null)[] => [...host.firstElementChild!.children].map((c) => c.getAttribute('data-bz'));
    const show = async (hp: number, two = true) => { await act(async () => { root.render(createElement(Row, { hp, two })); }); };
    await show(3); expect(z()).toEqual([null, null]);
    await show(5); expect(z()).toEqual(['1', '0']);
    await show(5, false); expect(z()).toEqual([null]);
    act(() => root.unmount());
  });
  it('the layers are used in the Shop and in combat, by every row of minions', () => {
    const css = readFileSync('packages/ui/src/styles.css', 'utf8');
    expect(css).toContain(':where(.row) > .card[data-bz] { z-index: calc(5 + var(--bz, 0)); }');
    expect(css).toContain(':where(.app.combat) .unit[data-bz] { z-index: calc(1 + var(--bz, 0)); }');
    expect(css.indexOf('.unit[data-bz]')).toBeLessThan(css.indexOf('.unit.attacking { z-index'));
    expect(readFileSync('packages/ui/src/Recruit.tsx', 'utf8').match(/useBadgeOrder\(/g)).toHaveLength(2);
  });
});
