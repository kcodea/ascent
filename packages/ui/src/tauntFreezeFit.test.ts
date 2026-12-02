import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { FRZ_DEFAULTS as FREEZE_DEFAULTS } from './freezeConfig';

// R-FREEZE-TAUNT-01 (owner 2026-10-28: "do taunt frames get the same effect as the minion frames for freeze? they
// should"). A Taunt minion wears the shield frame (`.tframe`), not `.stdframe`, so the frozen-shop ice needs its own
// rule or it falls back to the bare card box (small and low). Then (owner 2026-12-02: "why is freeze so much larger on
// taunt?"): seated on the shield's whole image canvas it was much bigger than a minion's, so it is now the minion ice
// itself, same box (at the oval's own frame numbers) and same fit dials. jsdom does not lay out, so this pins the CSS.
const css = readFileSync(fileURLToPath(new URL('./styles.css', import.meta.url)), 'utf8');

/** The declarations of the FIRST rule whose selector is exactly `selector`. */
function decls(selector: string): Record<string, string> {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = css.match(new RegExp(`^${esc}\\s*\\{([^}]*)\\}`, 'm'));
  if (!m) throw new Error(`no rule for selector: ${selector}`);
  const out: Record<string, string> = {};
  for (const d of m[1].replace(/\/\*[\s\S]*?\*\//g, '').split(';')) {
    const i = d.indexOf(':');
    if (i > 0) out[d.slice(0, i).trim()] = d.slice(i + 1).trim();
  }
  return out;
}
const TAUNT = "[data-zone='tavern'].frozen .card.taunt:not(.spellcard)::after";

describe('frozen Taunt ice is the minion ice (R-FREEZE-TAUNT-01)', () => {
  it('has the same box as a frozen oval minion, at the oval frame numbers', () => {
    const oval = decls("[data-zone='tavern'].frozen .card.stdframe::after");
    const ovalSh = decls('.card.compact.stdframe')['--sh']!;
    const ice = decls(TAUNT);
    for (const p of ['width', 'left', 'top', 'aspect-ratio']) {
      expect(ice[p], p).toBe(oval[p]!.replaceAll('var(--sh)', ovalSh));
    }
  });

  it('uses the minion fit dials by default', () => {
    expect(FREEZE_DEFAULTS.iceTauntW).toBe(FREEZE_DEFAULTS.iceW);
    expect(FREEZE_DEFAULTS.iceTauntH).toBe(FREEZE_DEFAULTS.iceH);
    expect(FREEZE_DEFAULTS.iceTauntX).toBe(FREEZE_DEFAULTS.iceX);
    expect(FREEZE_DEFAULTS.iceTauntY).toBe(FREEZE_DEFAULTS.iceY);
    const ice = decls(TAUNT);
    expect(ice['--frz-ice-w']).toBe(`var(--frz-ice-t-w, ${FREEZE_DEFAULTS.iceW / 100})`);
    expect(ice['--frz-ice-h']).toBe(`var(--frz-ice-t-h, ${FREEZE_DEFAULTS.iceH / 100})`);
    expect(ice['--frz-ice-x']).toBe(`var(--frz-ice-t-x, ${FREEZE_DEFAULTS.iceX}%)`);
    expect(ice['--frz-ice-y']).toBe(`var(--frz-ice-t-y, ${FREEZE_DEFAULTS.iceY}%)`);
  });

  it('the Taunt seat comes AFTER the base frozen rule, so it wins the cascade', () => {
    const base = css.indexOf('[data-zone="tavern"].frozen .card::after');
    const taunt = css.indexOf(TAUNT);
    expect(base).toBeGreaterThan(-1);
    expect(taunt).toBeGreaterThan(base);
  });
});
