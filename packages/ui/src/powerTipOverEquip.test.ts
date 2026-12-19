/**
 * R-HUD-POWER-TIP-OVER-EQUIP-01: a hovered (or tapped-open) power panel rises above the Equipment slot (z42), so the
 * hero power's tip is never covered by the Equipment. The rule must come after the Equipment rule to win.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'styles.css'), 'utf8');

describe('R-HUD-POWER-TIP-OVER-EQUIP-01', () => {
  it('the hovered panel sits above the Equipment slot, declared after it', () => {
    const equip = css.search(/\.statusbar \.heropanel\.equipslot \{[^}]*z-index: 42;/);
    const hover = css.indexOf('.statusbar .heropanel:hover, .statusbar .heropanel.tt-on { z-index: 43; }');
    expect(equip).toBeGreaterThan(-1);
    expect(hover).toBeGreaterThan(equip);
  });
});
