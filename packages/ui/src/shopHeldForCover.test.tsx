// @vitest-environment jsdom
/**
 * R-SHOP-HOLDS-COVER-01 (owner 2026-12-23: "looks like when curtain closes / going into combat, some of the game redraws
 * or something? like freeze is lost and some of the end of turn stuff seems lost"): the run flips to combat half a second
 * before the falling gate covers the Shop, and the Shop used to redraw on the flip.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { act, useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { mount, type Mounted } from './renderedText.mount';
import { useHeldWhile } from './screenSwap';
import { shopHeldForCover, WIPE_ENTRY, WIPE_EXIT } from './wipeMachine';

const recruit = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'Recruit.tsx'), 'utf8');
let ui: Mounted | null = null;
afterEach(() => { ui?.unmount(); ui = null; });

describe('the Shop holds until the gate covers it (R-SHOP-HOLDS-COVER-01)', () => {
  it('held from the commit to full cover, never in the fight or in the Shop', () => {
    expect(WIPE_ENTRY.filter((w) => shopHeldForCover(true, w))).toEqual(['idle', 'chargeIn', 'coverIn']);
    expect([...WIPE_ENTRY, ...WIPE_EXIT].some((w) => shopHeldForCover(false, w))).toBe(false);
    expect(shopHeldForCover(true, 'primeOut'), 'the fight stays the fight on the way out').toBe(false);
    expect(shopHeldForCover(true, 'coverOut')).toBe(false);
  });

  it('the ice, the buttons, the clock and the round label ask it, not the bare phase', () => {
    expect(recruit).toContain('frozen={!!run.frozen && (!inCombat || shopHeld)}');
    expect(recruit).toContain("`shopbar${fightShown ? ' closing' : ''}`");
    expect(recruit).not.toContain('combat={inCombat}');
    expect(recruit.match(/combat=\{fightShown\}/g), 'Freeze and Refresh').toHaveLength(2);
    expect(recruit).toContain('{fightShown && !godMode && <CombatRoundLabel');
  });

  it('useHeldWhile keeps the last value from before the hold, then takes the new one', () => {
    const Charges = ({ held, n }: { held: boolean; n: number }): JSX.Element => <b>{useHeldWhile(held, n)}</b>;
    const seen: string[] = [];
    // One mounted instance walked through: spent (0) → committed (the charge is back) → covered.
    let step: (s: { held: boolean; n: number }) => void = () => {};
    const Host = (): JSX.Element => { const [s, set] = useState({ held: false, n: 0 }); step = set; return <Charges {...s} />; };
    ui = mount(<Host />);
    const read = (): void => { seen.push(ui!.container.textContent ?? ''); };
    read();
    act(() => step({ held: true, n: 1 })); read();
    act(() => step({ held: false, n: 1 })); read();
    expect(seen).toEqual(['0', '0', '1']);
  });
});
