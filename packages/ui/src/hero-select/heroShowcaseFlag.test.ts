// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => { vi.unstubAllEnvs(); vi.doUnmock('../touchUi'); vi.resetModules(); localStorage.clear(); });

it('is on by default, and a DEV client can turn it off (remembered)', async () => {
  vi.resetModules();
  const { heroShowcaseOn, setHeroShowcase } = await import('./heroShowcaseFlag');
  expect(heroShowcaseOn()).toBe(true);
  setHeroShowcase(false);
  expect(heroShowcaseOn()).toBe(false);
  expect(localStorage.getItem('ascent.heroShowcase')).toBe('0');
  setHeroShowcase(true);
  expect(heroShowcaseOn()).toBe(true);
});

it('a production build is always on it, whatever this machine remembered', async () => {
  vi.resetModules();
  vi.stubEnv('DEV', false);
  localStorage.setItem('ascent.heroShowcase', '0');
  const { heroShowcaseOn } = await import('./heroShowcaseFlag');
  expect(heroShowcaseOn()).toBe(true);
});

it('phones and tablets get the showcase cards too (owner 2026-12-16: "they should be the hero showcase cards we have on main")', async () => {
  vi.resetModules();
  vi.stubEnv('DEV', false);
  vi.doMock('../touchUi', () => ({ touchUi: () => ({ on: true }), onTouchUiChange: () => () => undefined }));
  const { heroShowcaseOn } = await import('./heroShowcaseFlag');
  expect(heroShowcaseOn()).toBe(true);
});

it('on a phone a re-roll is a quiet crossfade: no swelling buttons, no flare over the portraits (owner 2026-12-16)', async () => {
  const { readFileSync } = await import('node:fs');
  const css = readFileSync('packages/ui/src/hero-select/heroShowcase.css', 'utf8');
  const phone = (sel: string): string => css.split('\n').find((l) => l.startsWith('html[data-touch-ui][data-touch-small] .heroselect.hss ') && l.includes(`${sel} {`)) ?? '';
  expect(phone('.hss-reroll-gone')).toContain('animation: dyingfade');
  expect(phone('.hcswap-shine')).toContain('display: none');
  expect(phone('.hcswap-in')).toContain('animation: none');
});

it('R-PHONE-HERO-SHOWCASE-01: a phone never overlaps the Ancients to make them larger', () => {
  const phone = readFileSync(join(__dirname, 'heroShowcase.css'), 'utf8').split('\n').filter((l) => l.startsWith('html[data-touch-ui][data-touch-small]') && l.includes('.hanc-'));
  expect(phone.join('\n')).toMatch(/\.hanc-row \{ gap: calc\([1-9]/);
  expect(phone.join('\n')).not.toMatch(/\.hanc-med[^{]*\{[^}]*margin-left: calc\(-/);
});
