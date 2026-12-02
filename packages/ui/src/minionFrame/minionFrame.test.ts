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
const SRC = join(root, 'assets-src/card-frames/minion');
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
      for (const set of SETS) expect(existsSync(join(SRC, set, `side-${colour}.png`)), `${set}/side-${colour}.png`).toBe(true);
    }
    for (const set of SETS) expect(existsSync(join(SRC, set, 'ring.png')), `${set}/ring.png`).toBe(true);
  });

  it('has the spell, Taunt and tier source art', () => {
    const C = join(root, 'assets-src/card-frames');
    for (const f of ['spell/silver.png', 'spell/gold.png', 'taunt/silver.png', 'taunt/gilded.png']) expect(existsSync(join(C, f)), f).toBe(true);
    for (const set of SETS) for (let n = 1; n <= 7; n++) expect(existsSync(join(C, `tier/${set}-${n}.png`)), `tier/${set}-${n}.png`).toBe(true);
  });

  it('seats side gems on the centre line of the ring and has no top gem', () => {
    for (const set of SETS) {
      const s = (cfg.sets as Record<string, { sideGem: { at: number }; mainGem?: unknown }>)[set]!;
      expect(s.sideGem.at).toBe(0.5);
      expect(s.mainGem).toBeUndefined();
    }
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
    // z1, and later in the card than `.art` (also z1): above the portrait, but UNDER every z2 keyword aura on the
    // art (Flurry, the Rise dome, Rebirth's veil), which it would otherwise darken at the rim (review 2026-12-01).
    expect(rule).toMatch(/z-index:\s*1;/);
    expect(rule).not.toMatch(/animation|transition|filter/);
    const card = readFileSync(join(here, '../Card.tsx'), 'utf8');
    expect(card.indexOf('className={`artimg')).toBeGreaterThan(-1);
    expect(card.indexOf('className={`cinner')).toBeGreaterThan(card.indexOf('className={`artimg'));
    // it hides with its frame while that frame is still decoding, so a dark ring never shows before the ring itself
    expect(card).toContain('className={`cinner${frameFade.cls}`}');
  });

  // All lengths below are in card widths, measured from the card's anchor line (the `0.5` in the frame rules).
  const vars = body('.card.compact.stdframe');
  const num = (name: string) => Number(new RegExp(`--${name}:\\s*([\\d.]+)`).exec(vars)![1]);
  const sh = num('sh'), fill = num('fill'), frameY = num('frameY');
  const ratio = Number(/height: calc\(var\(--ccw\) \* ([\d.]+) \* var\(--sh\) \* var\(--fill\)\)/.exec(body('.card.compact.stdframe .art'))![1]);
  const openCy = measured.openCy * sh + frameY;
  const openTop = openCy - (measured.openH * sh) / 2, openBottom = openCy + (measured.openH * sh) / 2;

  it('the portrait window covers the opening with room to tuck under the ring', () => {
    expect(Math.abs(openCy)).toBeLessThan(0.005);
    expect(sh * fill - measured.openW * sh).toBeGreaterThan(0.04);
    expect(ratio * sh * fill - measured.openH * sh - 2 * Math.abs(openCy)).toBeGreaterThan(0.04);
  });

  // The window is only the CLIP. The picture inside it is a SQUARE, `contain`-fitted (so as wide as the window),
  // seated by --artY and scaled about the window's centre by --artZoom x --artBoost. It reaches the sides and the
  // bottom of the opening, but stops a little short of the TOP: the new ring has no plaque band painted in, so its
  // opening runs higher than the old oval's did. That strip (the tribe-tinted matte) is hidden by the TIER PLAQUE,
  // which the owner ruled stays where it is (2026-12-01: "Keep it covering the gem"). So the plaque's seat is now
  // load-bearing: move it down (--tier) and this fails, and the art needs growing before the plaque can move.
  it('the picture fills the opening, except a strip at the top that sits behind the tier plaque', () => {
    const artY = num('artY') / 100, zoom = num('artZoom') * num('artBoost'), tier = num('tier');
    const W = sh * fill, H = ratio * W;
    const centre = (-H / 2 + (H - W) * artY + W / 2) * zoom;
    const picTop = centre - (W * zoom) / 2, picBottom = centre + (W * zoom) / 2;
    expect(W * zoom).toBeGreaterThan(measured.openW * sh);
    expect(picBottom).toBeGreaterThan(openBottom);
    // the uncovered strip
    const strip = picTop - openTop;
    expect(strip).toBeGreaterThan(0);
    expect(strip).toBeLessThan(0.06);
    // the plaque: 0.765 card widths wide (its `--cpl-plate-all-w` default), as tall as its 1200x293 art makes it,
    // hung from the tier seat. It must start above the opening and end well below the top of the picture.
    const plaqueW = Number(/--cpl-plate-all-w, ([\d.]+)\)/.exec(body('.card.compact.stdframe img.tierbadge.tierplate'))![1]);
    const plaqueTop = -tier * sh + frameY, plaqueBottom = plaqueTop + plaqueW * (293 / 1200);
    expect(plaqueTop).toBeLessThan(openTop);
    expect(plaqueBottom - picTop).toBeGreaterThan(0.1); // room for a per-card art nudge (cardArt.data.json)
    // and it is wider than the strip: the opening's width on the line where the picture starts
    const a = (measured.openW * sh) / 2, b = (measured.openH * sh) / 2;
    const halfChord = a * Math.sqrt(1 - ((b - strip) / b) ** 2);
    expect(plaqueW / 2).toBeGreaterThan(halfChord + 0.1);
  });
});
