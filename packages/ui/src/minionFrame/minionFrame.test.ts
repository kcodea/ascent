import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TRIBES, type Tribe } from '@game/core';
import { CARD_INDEX } from '@game/content';
import cfg from './minionFrames.json';
import { minionFrameFile } from './minionFrame';
import measured from './minionFrame.measured.json';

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

describe('minionFrameFile', () => {
  const pairs = cfg.pairs as [Tribe, Tribe][];
  const isPair = (a: Tribe, b: Tribe) => pairs.some(([x, y]) => x === a && y === b);

  it('silver for a normal minion', () => expect(minionFrameFile('beast', undefined, false)).toBe('frames/minion/silver-beast.webp'));
  it('gilded for a golden minion', () => expect(minionFrameFile('beast', undefined, true)).toBe('frames/minion/gilded-beast.webp'));
  it('a printed pairing uses its pair image', () => {
    const [a, b] = pairs[0]!;
    expect(minionFrameFile(a, b, false)).toBe(`frames/minion/silver-${a}-${b}.webp`);
    expect(minionFrameFile(a, b, true)).toBe(`frames/minion/gilded-${a}-${b}.webp`);
  });
  it('an unbuilt pairing falls back to the first tribe, never a missing image', () => {
    // a pairing made during play that no card prints (Review Focus 1)
    let found: [Tribe, Tribe] | null = null;
    for (const a of TRIBES) for (const b of TRIBES) if (!found && a !== b && !isPair(a, b)) found = [a, b];
    const [a, b] = found!;
    expect(minionFrameFile(a, b, true)).toBe(`frames/minion/gilded-${a}.webp`);
    expect(minionFrameFile(a, b, false)).toBe(`frames/minion/silver-${a}.webp`);
  });
  it('same tribe twice is a single-tribe frame', () => expect(minionFrameFile('mech', 'mech', false)).toBe('frames/minion/silver-mech.webp'));
  it('no tribe is neutral', () => expect(minionFrameFile(undefined, undefined, false)).toBe('frames/minion/silver-neutral.webp'));
  it('every file it can return exists on disk', () => {
    const OUT = join(root, 'apps/web/public');
    for (const golden of [false, true]) for (const a of [undefined, ...TRIBES]) for (const b of [undefined, ...TRIBES]) {
      const f = minionFrameFile(a, b, golden);
      expect(existsSync(join(OUT, f)), f).toBe(true);
    }
  });
});

// The stylesheet's oval geometry is MEASURED from the art by `npm run frames:build` (minionFrame.measured.json).
// jsdom does not lay out, so these pin the CSS text to those numbers: a rebuilt frame with a different shape fails
// here until styles.css is updated to match.
describe('the stylesheet follows the measured frame', () => {
  const css = readFileSync(join(here, '../styles.css'), 'utf8');
  /** The bodies of EVERY rule whose selector list ends with `lastSelector`, joined. */
  const body = (lastSelector: string): string => {
    const esc = lastSelector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const all = [...css.matchAll(new RegExp(`^${esc}\\s*\\{([^}]*)\\}`, 'gm'))];
    if (!all.length) throw new Error(`no rule for selector: ${lastSelector}`);
    return all.map((m) => m[1]).join('\n');
  };
  const box = [
    `width: calc(var(--ccw) * ${measured.frameW} * var(--sh));`,
    `left: calc(var(--ccw) * (0.5 - ${measured.frameLeft} * var(--sh)));`,
    `top: calc(var(--ccw) * (0.5 - ${measured.frameTop} * var(--sh) + var(--dy) + var(--frameY)));`,
  ];

  it.each(['.cframe-img', '.cglow', '.cframe-tint', '.cinner'])('%s sits on the measured frame box', (layer) => {
    const rule = body(`.card.compact.stdframe ${layer}`);
    for (const line of box) expect(rule).toContain(line);
    if (layer !== '.cframe-img') expect(rule).toContain(`aspect-ratio: ${measured.aspect};`);
  });

  it('the glow rim and the tint are masked with the built outline, not the old oval', () => {
    expect(body('.card.compact.stdframe .cglow-rim')).toContain("url('/frames/minion/outline.webp?mask')");
    expect(body('.card.compact.stdframe .cframe-tint')).toContain("url('/frames/minion/outline.webp?mask')");
    expect(css).not.toContain('standard-oval');
  });

  it('the inner shadow is one static image per metal, under the frame and over the art', () => {
    const rule = body('.card.compact.stdframe .cinner');
    expect(rule).toContain("url('/frames/minion/shadow-silver.webp')");
    expect(body('.card.compact.stdframe.golden .cinner')).toContain("url('/frames/minion/shadow-gilded.webp')");
    expect(rule).toMatch(/z-index:\s*2;/);
    expect(rule).not.toMatch(/animation|transition|filter/);
  });

  it('the portrait window covers the opening with room to tuck under the ring', () => {
    const vars = body('.card.compact.stdframe');
    const num = (name: string) => Number(new RegExp(`--${name}:\\s*([\\d.]+)`).exec(vars)![1]);
    const sh = num('sh'), fill = num('fill'), frameY = num('frameY');
    const ratio = Number(/height: calc\(var\(--ccw\) \* ([\d.]+) \* var\(--sh\) \* var\(--fill\)\)/.exec(body('.card.compact.stdframe .art'))![1]);
    // widths / heights in card widths; the window is centred on the card's anchor line, the opening `off` below it
    const off = Math.abs(measured.openCy * sh + frameY);
    expect(off).toBeLessThan(0.005);
    expect(sh * fill - measured.openW * sh).toBeGreaterThan(0.04);
    expect(ratio * sh * fill - measured.openH * sh - 2 * off).toBeGreaterThan(0.04);
  });
});
