import { useLayoutEffect, type RefObject } from 'react';

/**
 * THE HIGHER MILESTONE IS ON TOP (R-MEDALLION-ORDER-01). Only side by side badges can touch: one minion's Health and the next
 * one's Attack. A badge cannot leave its own card's layer, so the CARD is lifted, just enough for every touching pair to be
 * right at once. The badge's own `data-milestone` decides, so the order changes when the medallion on screen does.
 */
export function badgeLevels(row: readonly { atk: number; hp: number }[]): number[] {
  const z = row.map(() => 0);
  // Each pass settles at least one more card, and a row has no loops, so `row.length` passes are always enough.
  for (let pass = 0, moved = true; moved && pass <= row.length; pass++) {
    moved = false;
    for (let i = 0; i + 1 < row.length; i++) {
      const left = row[i]!.hp, right = row[i + 1]!.atk;
      if (left > right && z[i]! <= z[i + 1]!) { z[i] = z[i + 1]! + 1; moved = true; }
      else if (right > left && z[i + 1]! < z[i]!) { z[i + 1] = z[i]!; moved = true; } // equal layers: the later card is on top
    }
  }
  return z;
}

const tierOf = (card: Element, stat: 'atk' | 'hp'): number => Number(card.querySelector(`.badge.${stat}`)?.getAttribute('data-milestone') ?? 0);

export function orderBadges(row: Element): void {
  const cards = [...row.children].filter((c): c is HTMLElement => c instanceof HTMLElement);
  const z = badgeLevels(cards.map((c) => ({ atk: tierOf(c, 'atk'), hp: tierOf(c, 'hp') })));
  const any = z.some((n) => n > 0); // a row with nothing to settle keeps its layers exactly as they were
  cards.forEach((c, i) => {
    const want = any ? String(z[i]) : null;
    if (c.getAttribute('data-bz') === want) return;
    if (want === null) { c.removeAttribute('data-bz'); c.style.removeProperty('--bz'); }
    else { c.setAttribute('data-bz', want); c.style.setProperty('--bz', want); }
  });
}

/** Keeps one row of minions in order. Runs when a badge changes version or a card comes, goes or moves: never per frame, no layout read. */
export function useBadgeOrder(ref: RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    const row = ref.current;
    if (!row) return undefined;
    const run = (): void => orderBadges(row);
    const cards = new MutationObserver(run), tiers = new MutationObserver(run);
    cards.observe(row, { childList: true });
    tiers.observe(row, { attributes: true, attributeFilter: ['data-milestone'], subtree: true });
    run();
    return () => { cards.disconnect(); tiers.disconnect(); };
  }, [ref]);
}
