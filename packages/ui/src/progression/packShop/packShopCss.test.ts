import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const css = readFileSync(fileURLToPath(new URL('./packShop.css', import.meta.url)), 'utf8');
/** The declarations of the first rule whose selector is exactly `sel`. */
const rule = (sel: string): string => {
  const at = css.indexOf(`\n${sel} {`);
  expect(at, `${sel} is in packShop.css`).toBeGreaterThanOrEqual(0);
  return css.slice(css.indexOf('{', at) + 1, css.indexOf('}', at));
};

describe('packShop.css', () => {
  it('Return to shop in the session grid is never squeezed by a full list (R-PROG-PACK-33)', () => {
    // a `.pressable` hides its overflow, so in the panel's flex column its min-height is 0: without `flex: none` a long
    // list shrinks it, cutting off its foot and sitting the letters low (owner 2026-12-04: "the button is off", "wrong.")
    expect(rule('.pks-session-back')).toMatch(/(^|;)\s*flex:\s*none\s*;/);
  });

  it('the main menu rests behind the shop, and the nav bar on top keeps its lights (R-PROG-PACK-52)', () => {
    expect(rule('html[data-pks-up] :is(.phk-aura, .ph-playaura):not(.ph-navhost *)')).toMatch(/display:\s*none/);
  });
});
