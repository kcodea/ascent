/**
 * R-ESCSELECT-LAYER-01 (owner 2026-10-28): an open Settings dropdown paints over the rows below it. The list is the
 * kit's PhSelect: it opens in its own layer over the whole page, so no row can ever cover it.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (f: string): string => readFileSync(join(__dirname, f), 'utf8');

describe('Settings dropdown layering', () => {
  it('every Settings dropdown is the kit select, whose list is a layer of its own above the page', () => {
    const settings = read('partyHome/pages/PhSettings.tsx');
    expect(settings).toMatch(/<PhSelect/);
    expect(settings).not.toMatch(/<select\b/);
    expect(read('partyHome/kit/index.tsx')).toMatch(/createPortal\(\s*<div className="phk-selectlayer"/);
    expect(read('partyHome/kit/kit.css')).toMatch(/\.phk-selectlayer \{ position: fixed; inset: 0; z-index: 900; \}/);
  });
});
