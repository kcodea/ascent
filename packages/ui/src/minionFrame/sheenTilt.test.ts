import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SHEEN_SHIFT_PCT, SHEEN_SPIN_DEG, sheenTransform } from './sheenTilt';

const root = join(__dirname, '../../../..');
const read = (p: string): string => readFileSync(join(root, p), 'utf8');

describe('glass sheen follows the drag tilt', () => {
  it('rests flat', () => expect(sheenTransform(0, 0)).toBe('translate(0.00%, 0.00%) rotate(0.00deg)'));

  it('lags the motion: moving east (rotateY > 0) slips it west, moving south (rotateX < 0) slips it north', () => {
    expect(sheenTransform(0, 1)).toBe(`translate(${(-SHEEN_SHIFT_PCT).toFixed(2)}%, 0.00%) rotate(${(-SHEEN_SPIN_DEG).toFixed(2)}deg)`);
    expect(sheenTransform(-1, 0)).toBe(`translate(0.00%, ${(-SHEEN_SHIFT_PCT).toFixed(2)}%) rotate(0.00deg)`);
  });

  it('never goes past full tilt', () => expect(sheenTransform(3, -9)).toBe(sheenTransform(1, -1)));

  it('is built per metal and laid on the frame box, straight after the inner shadow', () => {
    for (const set of ['silver', 'gilded']) expect(existsSync(join(root, `apps/web/public/frames/minion/sheen-${set}.webp`)), set).toBe(true);
    const css = read('packages/ui/src/styles.css');
    const rule = css.slice(css.indexOf('.card.compact.stdframe .csheen {'));
    const body = rule.slice(0, rule.indexOf('}'));
    expect(body).toContain("url('/frames/minion/sheen-silver.webp')");
    // static on a resting card: the only motion is the transform the drag loop writes
    expect(body).not.toMatch(/animation|transition|filter/);
    const card = read('packages/ui/src/Card.tsx');
    expect(card.indexOf('className={`csheen')).toBeGreaterThan(card.indexOf('className={`cinner${frameFade.cls}`} aria-hidden="true" />\n            {/* GLASS SHEEN'));
  });

  it('is written by the drag loop, on the sheen element only', () => {
    const recruit = read('packages/ui/src/Recruit.tsx');
    expect(recruit).toContain("tiltEl.querySelector<HTMLElement>('.csheen')");
    expect(recruit).toContain('sheenEl.style.transform = sheenTransform(rotX / f.tiltMax, rotY / f.tiltMax);');
  });
});
