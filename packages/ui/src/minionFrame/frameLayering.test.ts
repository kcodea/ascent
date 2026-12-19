import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// R-TIER-BADGE-LAYER-01 (owner 2026-12-02): "Tribe Gems should be behind ward, but the new tier medallion should be
// in front. Same as when frozen. Only tier medallion should be in front of the freeze image".
// The tribe gems are part of the frame image (`.cframe-img` / `.tframe-img`), so they sit wherever the frame sits.
// jsdom does not lay out or stack, so this pins the z-index each layer declares.
const css = readFileSync(fileURLToPath(new URL('../styles.css', import.meta.url)), 'utf8');

/** The z-index declared by the rule whose selector list contains exactly `selector` (the last such rule wins). */
function z(selector: string): number {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const found = [...css.matchAll(new RegExp(`(?:^|,\\s*|\\n)${esc}\\s*(?:,[^{]*)?\\{([^}]*)\\}`, 'g'))]
    .map((m) => /(?:^|[;\s])z-index:\s*(-?\d+)/.exec(m[1]!)?.[1])
    .filter((v): v is string => v !== undefined);
  if (!found.length) throw new Error(`no z-index for ${selector}`);
  return Number(found[found.length - 1]);
}

describe('the tier medallion is in front, the tribe gems are behind (R-TIER-BADGE-LAYER-01)', () => {
  const frame = Math.max(z('.card.compact.taunt .tframe'), z('.card.compact.stdframe .cframe'));
  const ward = z('.card.compact.dscard .wardglass');
  const immune = z('.card.compact .immshield');
  const ice = z('[data-zone="tavern"].frozen .card::after');
  const medallion = z('.card.compact img.tierbadge.tiershield');

  it('the gems (the frame) sit behind the Ward shell, the Immune shield and the ice', () => {
    expect(frame).toBeLessThan(ward);
    expect(frame).toBeLessThan(immune);
    expect(frame).toBeLessThan(ice);
  });
  it('the medallion sits in front of the Ward shell and the Immune shield', () => {
    expect(medallion).toBeGreaterThan(ward);
    expect(medallion).toBeGreaterThan(immune);
  });
  it('on a frozen shop card the medallion, and its text fallback, sit in front of the ice', () => {
    expect(z('[data-zone="tavern"].frozen .card .tierbadge')).toBeGreaterThan(ice);
  });
});
