import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TRIBES, type Tribe } from '@game/core';
import { CARD_INDEX } from '@game/content';
import cfg from './minionFrames.json';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '../../../..');
const SRC = join(root, 'assets-src/minion-frames');
const SETS = ['silver', 'gilded'] as const;

/** Every ordered [tribe, tribe2] a card prints, as "a/b" strings. */
function printedPairs(): string[] {
  const out = new Set<string>();
  for (const def of Object.values(CARD_INDEX)) {
    const d = def as { tribe?: Tribe; tribe2?: Tribe };
    if (d.tribe && d.tribe2 && d.tribe2 !== d.tribe) out.add(`${d.tribe}/${d.tribe2}`);
  }
  return [...out].sort();
}

describe('minion frame config', () => {
  it('gives every tribe a gem colour that has source art in both sets', () => {
    const colours = cfg.gemColour as Record<string, string>;
    for (const tribe of TRIBES) {
      const colour = colours[tribe];
      expect(colour, `gem colour for ${tribe}`).toBeTruthy();
      for (const set of SETS) {
        for (const piece of ['main', 'side']) {
          const file = join(SRC, set, `${piece}-${colour}.png`);
          expect(existsSync(file), `${set}/${piece}-${colour}.png`).toBe(true);
        }
      }
    }
    for (const set of SETS) expect(existsSync(join(SRC, set, 'ring.png')), `${set}/ring.png`).toBe(true);
    expect(existsSync(join(SRC, 'shadow.png')), 'shadow.png').toBe(true);
  });

  it('lists every printed two-tribe pairing', () => {
    const listed = new Set((cfg.pairs as string[][]).map(([a, b]) => `${a}/${b}`));
    for (const p of printedPairs()) {
      const [a, b] = p.split('/');
      expect(listed.has(p), `add ["${a}","${b}"] to minionFrames.json pairs and run npm run frames:build`).toBe(true);
    }
  });

  it('has a built image for every look, both metals', () => {
    const OUT = join(root, 'apps/web/public/frames/minion');
    for (const set of SETS) {
      expect(existsSync(join(OUT, `shadow-${set}.webp`)), `shadow-${set}.webp`).toBe(true);
      for (const tribe of TRIBES) expect(existsSync(join(OUT, `${set}-${tribe}.webp`)), `${set}-${tribe}.webp`).toBe(true);
      for (const [a, b] of cfg.pairs as string[][]) {
        expect(existsSync(join(OUT, `${set}-${a}-${b}.webp`)), `${set}-${a}-${b}.webp`).toBe(true);
      }
    }
    expect(existsSync(join(OUT, 'outline.webp')), 'outline.webp').toBe(true);
  });

  it('lists no pairing twice and none that no card prints', () => {
    const listed = (cfg.pairs as string[][]).map(([a, b]) => `${a}/${b}`).sort();
    expect(listed).toEqual(printedPairs());
  });
});
