import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// R-FREEZE-BTN-UNDER-SHOP-01 (owner 2026-12-02: "have cards show over the freeze button not under"). The Freeze button
// and the shop's `.zone[data-zone='tavern']` are siblings (Recruit.tsx), so the shop row's z-index must beat the
// button's, and the sell tint (`.sellzone`) must still paint over the row. jsdom does not lay out: this pins the CSS.
const css = readFileSync(fileURLToPath(new URL('./styles.css', import.meta.url)), 'utf8');
const recruit = readFileSync(fileURLToPath(new URL('./Recruit.tsx', import.meta.url)), 'utf8');

/** The LAST z-index declared for a rule whose selector is exactly `selector` (later rules win the cascade). */
function lastZ(selector: string): number {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const all = [...css.matchAll(new RegExp(`^${esc}\\s*\\{([^}]*)\\}`, 'gm'))]
    .map((m) => /z-index:\s*(-?\d+)/.exec(m[1]!)?.[1]).filter((z): z is string => z !== undefined);
  expect(all.length, selector).toBeGreaterThan(0);
  return Number(all[all.length - 1]);
}

describe('the shop cards show over the Freeze button', () => {
  it('the shop row is above the button, and the sell tint is not below the row', () => {
    const row = lastZ(".app:not(.combat) .zone[data-zone='tavern'] .row");
    const button = lastZ('.frzwrap.frzwrap');
    expect(row).toBeGreaterThan(button);
    expect(lastZ('.sellzone')).toBeGreaterThanOrEqual(row);
  });

  it('the button and the shop zone are siblings, with the shop later (so equal layers still put the shop on top)', () => {
    const btn = recruit.indexOf('<FreezeButton');
    const zone = recruit.indexOf('data-zone="tavern">');
    const sell = recruit.indexOf('className={`sellzone');
    expect(btn).toBeGreaterThan(-1);
    expect(zone).toBeGreaterThan(btn);
    expect(sell).toBeGreaterThan(zone);
  });
});
