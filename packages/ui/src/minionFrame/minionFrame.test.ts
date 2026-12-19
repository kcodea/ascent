import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TRIBES, type Tribe } from '@game/core';
import { CARD_INDEX } from '@game/content';
import cfg from './minionFrames.json';
import { minionFrameFile, tauntFrameFile } from './minionFrame';
import measured from './minionFrame.measured.json';
import { coversMirrored, ovalArtFrame } from '../cardArtCover';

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

const pairs = cfg.pairs as [Tribe, Tribe][];
/** The tribes that have a gem of their own (every tribe but neutral). */
const NAMED = (Object.keys(cfg.gemColour) as Tribe[]).filter((t) => t !== 'neutral');
const isPair = (a: Tribe, b: Tribe) => pairs.some(([x, y]) => x === a && y === b);
/** A pairing made during play that no card prints. */
function unprintedPair(): [Tribe, Tribe] {
  for (const a of TRIBES) for (const b of TRIBES) if (a !== b && !isPair(a, b)) return [a, b];
  throw new Error('every pairing is printed');
}

describe('minionFrameFile', () => {

  it('silver for a normal minion', () => expect(minionFrameFile('beast', undefined, false)).toBe('frames/minion/silver-beast.webp'));
  it('gilded for a golden minion', () => expect(minionFrameFile('beast', undefined, true)).toBe('frames/minion/gilded-beast.webp'));
  it('a printed pairing uses its pair image', () => {
    const [a, b] = pairs[0]!;
    expect(minionFrameFile(a, b, false)).toBe(`frames/minion/silver-${a}-${b}.webp`);
    expect(minionFrameFile(a, b, true)).toBe(`frames/minion/gilded-${a}-${b}.webp`);
  });
  it('a pairing made in play that no card prints still shows BOTH tribes (R-FRAME-GEMS-GAINED-01)', () => {
    // owner 2026-12-02: "Yes a tribe gained should be reflected in the gems on the side"
    const [a, b] = unprintedPair();
    for (const golden of [false, true]) {
      const f = minionFrameFile(a, b, golden);
      expect([`frames/minion/${golden ? 'gilded' : 'silver'}-${a}-${b}.webp`, `frames/minion/${golden ? 'gilded' : 'silver'}-${b}-${a}.webp`]).toContain(f);
    }
  });
  it('every two different tribes have a pair image, and a printed order is kept', () => {
    for (const a of NAMED) for (const b of NAMED) {
      if (a === b) continue;
      const f = minionFrameFile(a, b, false);
      expect([`frames/minion/silver-${a}-${b}.webp`, `frames/minion/silver-${b}-${a}.webp`], `${a} + ${b}`).toContain(f);
      if (isPair(a, b)) expect(f).toBe(`frames/minion/silver-${a}-${b}.webp`);
    }
  });
  it('a neutral minion that gains a tribe wears that tribe', () => {
    expect(minionFrameFile('neutral', 'mech', false)).toBe('frames/minion/silver-mech.webp');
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

  // With the tier plaque gone the top of the opening is no longer hidden, so the square picture itself must cover
  // the whole opening, top and bottom (R-MINION-ART-FILL-01).
  // Since 2026-12-09 the family zoom is 1 and the picture's own reflections fill the rest (coversMirrored).
  it('the family art covers the whole opening, with its mirrored edges', () => expect(coversMirrored(ovalArtFrame(css, measured), {})).toBe(true));

  // THE TIER BADGE (owner 2026-12-01): one numbered shield, in place of the plaque, the stars and the Tier 7 halo.
  it('has a built tier shield for every tier and metal', () => {
    for (const set of SETS) for (let n = 1; n <= 7; n++) {
      expect(existsSync(join(root, `apps/web/public/frames/tier/${set}-${n}.webp`)), `tier/${set}-${n}.webp`).toBe(true);
    }
  });

  it('the tier shield is one static image, a fixed share of the card wide, seated on the top band of the ring', () => {
    const rule = body('.card.compact img.tierbadge.tiershield');
    expect(rule).toContain(`width: calc(var(--ccw) * ${cfg.tier.width});`);
    expect(rule).toContain('aspect-ratio: 1010 / 1138;');
    expect(rule).not.toMatch(/animation|transition/);
    expect(num('tier')).toBe(measured.tierSeat);
    expect(css).not.toMatch(/tierplate|tierstars|tierglow/);
  });

  // R-TIER-BADGE-BOARD-01: a board minion shows no badge, but keeps an unpainted seat of the SAME box in the same
  // place, so the FX that anchor to `.tierbadge` (damage formation, quest emblem) stand where the badge would be.
  it('a board minion keeps an unpainted seat the size of the shield', () => {
    const rule = body('.card.compact .tierbadge.tierseat');
    expect(rule).toMatch(/visibility:\s*hidden;/);
    expect(rule).toContain(`width: calc(var(--ccw) * ${cfg.tier.width});`);
    expect(rule).toContain('aspect-ratio: 1010 / 1138;');
    expect(rule).toMatch(/padding:\s*0;/);
    expect(rule).toMatch(/border:\s*none;/);
  });

  // THE SPELL ARCH (owner 2026-12-01): a bare silver arch, built and measured like the oval. The Set 4 Whisper arch
  // keeps its own painted art and the old arch's numbers.
  describe('the spell arch', () => {
    const m = (measured as unknown as { spell: Record<string, number | string> }).spell;
    it('is built: frame, art window, shadow', () => {
      for (const f of ['silver.webp', 'window.webp', 'shadow-silver.webp']) expect(existsSync(join(root, 'apps/web/public/frames/spell', f)), f).toBe(true);
    });
    it('the stylesheet follows the measured arch', () => {
      const v = body('.card.compact.spellframe');
      expect(v).toContain(`--sfW: ${m.frameW};`);
      expect(v).toContain(`--sfL: ${m.frameLeft};`);
      expect(v).toContain(`--sfT: ${m.frameTop};`);
      expect(v).toContain(`--sfCy: ${m.winCy};`);
      expect(v).toContain(`--tier: ${m.tierSeat};`);
      expect(v).toContain("--sfMask: var(--pa-spell-window-mask, url('/frames/spell/window.webp?mask'));");
      expect(v).toContain(`--sfAspect: ${m.aspect};`);
      const fill = Number(/--fill:\s*([\d.]+)/.exec(v)![1]);
      expect(Number(/--artW:\s*([\d.]+)/.exec(v)![1])).toBeCloseTo((m.winW as number) / fill, 3);
      expect(Number(/--artAR:\s*([\d.]+)/.exec(v)![1])).toBeCloseTo((m.winH as number) / fill, 3);
      for (const layer of ['.cframe-img', '.cglow', '.cframe-tint', '.cinner']) {
        expect(body(`.card.compact.spellframe ${layer}`), layer).toContain('width: calc(var(--ccw) * var(--sfW) * var(--sh));');
      }
    });
    it('the Whisper arch keeps the old numbers', () => {
      const w = body('.card.compact.spellframe.whisperframe');
      for (const line of ['--sfW: 1.239;', '--sfL: 0.6194;', '--sfT: 0.8517;', '--tier: 0.68;', "--sfMask: var(--pa-spell-art-window-arch-mask, url('/frames/spell-art-window-arch.webp?mask'));", '--sfAspect: 705 / 862;']) expect(w).toContain(line);
      expect(body('.card.compact.spellframe.whisperframe .cinner')).toMatch(/display:\s*none;/);
      expect(body('.card.compact.spellframe.whisperframe .cglow-rim')).toContain("url('/frames/spell-frame-arch.webp?mask')");
    });
    it("has the inner shadow, static, on the arch's own box", () => {
      const rule = body('.card.compact.spellframe .cinner');
      expect(rule).toContain("url('/frames/spell/shadow-silver.webp')");
      expect(rule).toContain('aspect-ratio: var(--sfAspect);');
      expect(rule).toMatch(/z-index:\s*1;/);
      expect(rule).not.toMatch(/animation|transition|filter/);
    });
    it('the glow rim and tint follow the new arch', () => {
      expect(body('.card.compact.spellframe .cglow-rim')).toContain("url('/frames/spell/silver.webp?mask')");
    });
    it('the family --sh values match the frame definition', () => {
      expect(Number(/--sh:\s*([\d.]+)/.exec(body('.card.compact.spellframe'))![1])).toBe((cfg as unknown as { sh: { spell: number; oval: number } }).sh.spell);
      expect(Number(/--sh:\s*([\d.]+)/.exec(body('.card.compact.stdframe'))![1])).toBe((cfg as unknown as { sh: { oval: number } }).sh.oval);
    });
    it('Card uses the new arch, keeps the Whisper arch, and marks a Whisper card', () => {
      const card = readFileSync(join(here, '../Card.tsx'), 'utf8');
      expect(card).toContain("publicArt(`frames/spell/silver.webp`)");
      expect(card).toContain('whisperframe');
      // the spell block has its own inner shadow
      const spellBlock = card.slice(card.indexOf('{useSpellFrame && ('));
      expect(spellBlock.indexOf('className={`cinner${frameFade.cls}`}')).toBeGreaterThan(-1);
      expect(spellBlock.indexOf('className={`cinner${frameFade.cls}`}')).toBeLessThan(spellBlock.indexOf('cframe-tint'));
    });
  });

  // THE TAUNT SHIELD (owner 2026-12-01): a new silver and gilded shield, built like the oval, with the tribe gems on
  // its side blocks at the oval's gem size.
  describe('the Taunt shield', () => {
    const m = (measured as unknown as { taunt: Record<string, number | string> }).taunt;
    it('names a built image for every look it can be asked for', () => {
      for (const golden of [false, true]) for (const a of [undefined, ...TRIBES]) for (const b of [undefined, ...TRIBES]) {
        const f = tauntFrameFile(a, b, golden);
        expect(existsSync(join(root, 'apps/web/public', f)), f).toBe(true);
      }
      expect(tauntFrameFile('beast', undefined, false)).toBe('frames/taunt/silver-beast.webp');
      expect(tauntFrameFile(undefined, undefined, true)).toBe('frames/taunt/gilded-neutral.webp');
      expect(tauntFrameFile(pairs[0]![0], pairs[0]![1], true)).toBe(`frames/taunt/gilded-${pairs[0]![0]}-${pairs[0]![1]}.webp`);
    });
    it('an unprinted pairing shows both tribes (R-FRAME-GEMS-GAINED-01)', () => {
      const [a, b] = unprintedPair();
      expect([`frames/taunt/silver-${a}-${b}.webp`, `frames/taunt/silver-${b}-${a}.webp`]).toContain(tauntFrameFile(a, b, false));
    });
    it('the Ward shell (and Resilient Ward) on a Taunt card is the oval minion bubble, identical in size, shape and seat', () => {
      // owner 2026-12-02: "i dont care that the bubble doesnt fit the shield. di just want it identical in shape to the
      // ward bubble for non taunt"
      const oval = body('.card.compact.stdframe.dscard .wardglass');
      const ward = body('.card.compact.taunt.dscard .wardglass');
      const decl = (r: string, p: string): string => new RegExp(`(?:^|[;{\\s])${p.replace(/[-]/g, '\\-')}:\\s*([^;]+);`).exec(r)?.[1]?.trim() ?? '';
      for (const p of ['--wg-base', '--wg-ar', 'left', 'top']) expect(decl(ward, p), p).toBe(decl(oval, p));
      // ...read at the oval's own frame numbers, not the shield's
      const ovalVars = body('.card.compact.stdframe');
      for (const v of ['--sh', '--dy', '--frameY']) expect(decl(ward, v), v).toBe(decl(ovalVars, v));
    });
    it('the Immune shield is seated on the NEW shield body (gems included)', () => {
      // owner 2026-12-02: "Use the new taunt [frame] under ward and immune. And resilient ward."
      const imm = body('.card.compact.taunt .immshield');
      expect(imm).toContain(`top: calc(var(--ccw) * (0.5 + ${m.bodyCy} * var(--sh, 1)) + 3px);`);
      expect(imm).toContain(`width: calc(var(--ccw) * ${m.bodyW} * 1.0473 * var(--sh, 1) * 1.13);`);
      expect(imm).toContain(`height: calc(var(--ccw) * ${m.bodyH} * 1.0404 * var(--sh, 1) * 1.05);`);
      // nothing in the stylesheet still carries the old shield's numbers
      expect(css).not.toMatch(/1\.527 \* var\(--sh/);
    });
    it('is built with an outline and a shadow per metal', () => {
      for (const f of ['outline.webp', 'shadow-silver.webp', 'shadow-gilded.webp']) expect(existsSync(join(root, 'apps/web/public/frames/taunt', f)), f).toBe(true);
    });
    it('the window is traced as a 24 to 32 point heater', () => {
      const pts = String(m.heater).replace(/^polygon\(|\)$/g, '').split(',');
      expect(pts.length).toBeGreaterThanOrEqual(24);
      expect(pts.length).toBeLessThanOrEqual(32);
    });
    it('the stylesheet follows the measured shield', () => {
      const vars = body('.card.compact.taunt');
      expect(vars).toContain(`--heater: ${m.heater};`);
      expect(vars).toContain(`--tier: ${m.tierSeat};`);
      expect(Number(/--sh:\s*([\d.]+)/.exec(vars)![1])).toBe((cfg as unknown as { sh: { taunt: number } }).sh.taunt);
      const frame = body('.card.compact.taunt .tframe-img');
      expect(frame).toContain(`width: calc(var(--ccw) * ${m.frameW} * var(--sh));`);
      expect(frame).toContain(`left: calc(var(--ccw) * (0.5 - ${m.frameLeft} * var(--sh)));`);
      expect(frame).toContain(`top: calc(var(--ccw) * (0.5 - ${m.frameTop} * var(--sh)));`);
      const art = body('.card.compact.taunt .art');
      expect(art).toContain(`width: calc(var(--ccw) * ${m.winW} * var(--sh));`);
      expect(art).toContain(`height: calc(var(--ccw) * ${m.winH} * var(--sh));`);
      expect(body('.card.compact.taunt .tierbadge')).toContain(`top: calc(var(--ccw) * (0.5 - var(--tier) * var(--sh) + ${(cfg as unknown as { tier: { tauntNudge: number } }).tier.tauntNudge}));`);
      expect(body('.card.compact.taunt .cglow-rim')).toContain("url('/frames/taunt/outline.webp?mask')");
      const glow = body('.card.compact.taunt .cglow');
      expect(glow).toContain(`width: calc(var(--ccw) * ${m.frameW} * var(--sh)); aspect-ratio: ${m.aspect};`);
    });
    it('has the inner shadow per metal, static', () => {
      const rule = body('.card.compact.taunt .cinner');
      expect(rule).toContain("url('/frames/taunt/shadow-silver.webp')");
      expect(rule).toContain(`aspect-ratio: ${m.aspect};`);
      expect(body('.card.compact.taunt.golden .cinner')).toContain("url('/frames/taunt/shadow-gilded.webp')");
      expect(rule).toMatch(/z-index:\s*1;/);
      expect(rule).not.toMatch(/animation|transition|filter/);
    });
    it('the old painted shields are gone', () => {
      expect(css).not.toContain('taunt-shield.png');
      expect(css).not.toContain('tf-band');
      const card = readFileSync(join(here, '../Card.tsx'), 'utf8');
      expect(card).not.toMatch(/TRIBE_TAUNTS|tf-gold|taunt-shield/);
      expect(existsSync(join(root, 'apps/web/public/frames/taunt-shield.png'))).toBe(false);
      expect(existsSync(join(root, 'apps/web/public/frames/taunt-beast.webp'))).toBe(false);
    });
  });
});
