/**
 * R-RAIL-SCOUT-SHOP-ROW-01 (owner report 2026-12-02: "nothing pops up on the opponent rail mouseover for some reason").
 *
 * The scout card logic was fine (lobbyRailScoutDelay.test.tsx still passes). What broke was REACHING the seats. Since the
 * Shop took the combat z-order (#2978, 2026-12-02), `.app` is no longer a stacking context, so the Shop row (z40, the
 * whole board wide) and the docked rail (z40) stack in the same context, and the row comes later in the tree. The row's
 * empty box sat over the top rail seats: they never got the mouseenter, so no scout card opened. Checked live in an
 * isolated headless Chromium on the flows build: elementFromPoint on the top three seats returned the Shop row before,
 * and the seat after. jsdom does not lay out or stack, so the CSS contract is pinned here.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(__dirname, 'styles.css'), 'utf8');
const docked = readFileSync(join(__dirname, 'lobbyRailDocked.css'), 'utf8');
/** The declarations of every rule whose selector is exactly `selector`, joined. */
const decls = (src: string, selector: string): string => {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return [...src.matchAll(new RegExp(`^${esc}\\s*\\{([^}]*)\\}`, 'gm'))].map((m) => m[1]).join(';');
};
const ROW = ".app:not(.combat) .zone[data-zone='tavern'] .row";

describe('R-RAIL-SCOUT-SHOP-ROW-01: the Shop row never covers the opponent rail', () => {
  it('the Shop row ties the docked rail on z-index, which is why its empty box must not take the pointer', () => {
    const z = (s: string): number => Number(/z-index:\s*(-?\d+)/.exec(s)?.[1]);
    expect(z(decls(css, ROW))).toBe(40);
    expect(z(decls(docked, 'html:root .lobbyrail.lrv-docked:not(.guidesview), html:root .lobbyrailhead.lrv-docked:not(.guidesview)'))).toBe(40);
  });

  it('the Shop row lets the pointer through its empty box; its cards still take it', () => {
    expect(decls(css, ROW)).toMatch(/pointer-events:\s*none/);
    // The children come back at zero weight, so a child's own pointer-events rule still decides for it.
    // Not keyed on `.combat` (R-PERF-APP-CLASS-01): in a fight the row takes the pointer, so this changes nothing there.
    expect(decls(css, ":where(.app .zone[data-zone='tavern'] .row) > *")).toMatch(/pointer-events:\s*auto/);
  });
});
