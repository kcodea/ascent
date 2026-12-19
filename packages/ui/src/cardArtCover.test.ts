import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { CARD_INDEX } from '@game/content';
import cardArt from './cardArt.data.json';
import measured from './minionFrame/minionFrame.measured.json';
import { type ArtEntry, covers, coversMirrored, coverFix, ovalArtFrame, pictureBox, spellArtFrame, tauntArtFrame } from './cardArtCover';

// R-MINION-ART-FILL-01: a minion's square picture must cover the whole opening of its oval frame, so no flat picture
// edge ever shows inside the ring. jsdom does not lay out, so this models what the stylesheet does (cardArtCover.ts)
// from the stylesheet's own numbers and the frame's measured opening.
const css = readFileSync(fileURLToPath(new URL('./styles.css', import.meta.url)), 'utf8');
const oval = ovalArtFrame(css, measured);

/** A card that draws in the oval: a minion, not a spell or a Ruby (those use the spell frame). */
function isOvalCard(id: string): boolean {
  const def = (CARD_INDEX as Record<string, { spell?: boolean; ruby?: boolean } | undefined>)[id];
  return !!def && !def.spell && !def.ruby;
}
/** A card that draws in the spell arch: a spell or a Ruby. */
function isSpellCard(id: string): boolean {
  const def = (CARD_INDEX as Record<string, { spell?: boolean; ruby?: boolean } | undefined>)[id];
  return !!def && (!!def.spell || !!def.ruby);
}

describe('oval art covers its opening (R-MINION-ART-FILL-01)', () => {
  it('reads the oval family from the stylesheet', () => {
    expect(oval.name).toBe('oval');
    expect(oval.fit).toBe('contain');
    expect(oval.boost).toBe(1); // owner 2026-12-09: "set the fill boost to 1 too"
    expect(oval.winH).toBeGreaterThan(oval.winW);
  });

  // Owner 2026-12-09: "can we set all minion cart art zoom to 1?". At zoom 1 the picture is narrower than tall
  // openings need, so the family default covers the oval with its mirrored edges, like a hand-framed card.
  it('the family zoom is 1 and covers the oval with its mirrored edges', () => {
    expect(oval.zoom).toBe(1);
    expect(coversMirrored(oval, {})).toBe(true);
  });

  // Relaxed 2026-12-09 (owner: "can we create extended edges to each cards art? even if its just reflected or
  // something? so we have a bit more flexibility", then "Yes, relax it"): the picture's edges are continued by its own
  // reflection, so a hand-framed minion may be drawn smaller than the opening as long as picture + reflections cover it.
  it('every hand-framed minion covers the oval, with its mirrored edges', () => {
    for (const [id, e] of Object.entries(cardArt as Record<string, ArtEntry>)) {
      if (isOvalCard(id)) expect(coversMirrored(oval, e), id).toBe(true);
    }
  });

  it('the reflections triple the picture: zoom 1 covers only with them, and a third of the size is too small', () => {
    expect(coversMirrored(oval, { zoom: 1.0 })).toBe(true);
    expect(covers(oval, { zoom: 1.0 })).toBe(false);
    expect(coversMirrored(oval, { zoom: 0.3 })).toBe(false);
  });

  it('the stylesheet draws the reflections on the oval and on the Taunt shield', () => {
    for (const fam of ['stdframe', 'taunt']) {
      expect(css).toContain(`.card.compact.${fam} .art .artmirror {`);
      expect(css).toContain(`.card.compact.${fam} .art .artmirror img:nth-child(8)`);
    }
  });

  // Owner 2026-12-18: "i see these lines often now in different areas of the game". The overlap was a share of the window
  // (0.22% to 0.3%), under half a pixel on a small board, so whole-pixel rounding opened a hairline at the join.
  it('every reflection tucks a fixed number of pixels under the picture, never a share of the window', () => {
    const lap = /\.card\.compact \.art \.artmirror \{ --artlap: ([\d.]+)px; \}/.exec(css);
    expect(Number(lap?.[1])).toBeGreaterThanOrEqual(3); // 2px still showed a seam in a half-size window
    for (const fam of ['stdframe', 'taunt']) {
      const moves = [...css.matchAll(new RegExp(`^\\.card\\.compact\\.${fam} \\.art \\.artmirror img[^{]*\\{([^}]*)\\}`, 'gm'))]
        .map((m) => /transform: (.*?);/.exec(m[1]!)?.[1] ?? '');
      expect(moves).toHaveLength(8);
      for (const [i, t] of moves.entries()) {
        expect(t.match(/var\(--artlap\)/g), `${fam} ${i + 1}: ${t}`).toHaveLength(i < 4 ? 1 : 2); // corners move both ways
      }
    }
  });

  it('the Taunt picture is its whole square, so its sides reach the side reflections', () => {
    const body = /^\.card\.compact\.taunt \.art \.artimg \{([^}]*)\}/m.exec(css)![1]!;
    const square = measured.taunt.winH / measured.taunt.winW;
    const width = Number(/width: ([\d.]+)%/.exec(body)![1]) / 100;
    expect(width).toBeCloseTo(square, 3);
    expect(Number(/left: (-[\d.]+)%/.exec(body)![1]) / 100).toBeCloseTo((1 - width) / 2, 3); // centred
    expect(Number(/--ca-tx, 0%\) \* ([\d.]+)/.exec(body)![1])).toBeCloseTo(1 / square, 3); // x is still a percent of the window
  });

  it('a shift moves the picture by that share of the window', () => {
    const a = pictureBox(oval, {}), b = pictureBox(oval, { x: 10, y: -10 });
    expect(b.l - a.l).toBeCloseTo(oval.winW * 0.1, 6);
    expect(b.t - a.t).toBeCloseTo(-oval.winH * 0.1, 6);
  });

  // coverFix is the old strict fixer (no reflections); it is exercised at the zoom the family had when it was written
  const strict = { ...oval, zoom: 1.21, boost: 1.16 };
  it('fixes an extreme entry with the smallest change', () => {
    const bad: ArtEntry = { y: 33, zoom: 0.9 };
    const fixed = coverFix([strict], bad);
    expect(covers(strict, fixed)).toBe(true);
    expect(fixed.zoom!).toBeGreaterThan(0.9);
    expect(fixed.y!).toBeLessThan(33);
    expect(fixed.y!).toBeGreaterThan(0); // it keeps the direction of Mike's shift
    expect(coverFix([strict], fixed)).toEqual(fixed); // a second pass changes nothing
  });

  it('leaves a covering entry alone', () => expect(coverFix([oval], { x: 1, y: 1, zoom: 1.6 })).toEqual({ x: 1, y: 1, zoom: 1.6 }));

  it('the spell family covers the arch', () => {
    const spell = spellArtFrame(css, measured.spell);
    expect(spell.fit).toBe('cover');
    expect(spell.boost).toBe(1);
    expect(covers(spell, {})).toBe(true);
  });

  it('every hand-framed spell covers the arch', () => {
    const spell = spellArtFrame(css, measured.spell);
    for (const [id, e] of Object.entries(cardArt as Record<string, ArtEntry>)) {
      if (isSpellCard(id)) expect(covers(spell, e), id).toBe(true);
    }
  });

  it('the Taunt family covers the Taunt shield, and every hand-framed minion does with its mirrored edges', () => {
    const taunt = tauntArtFrame(css, measured.taunt);
    expect(taunt.fit).toBe('cover');
    expect(covers(taunt, {})).toBe(true);
    for (const [id, e] of Object.entries(cardArt as Record<string, ArtEntry>)) {
      if (isOvalCard(id)) expect(coversMirrored(taunt, e), id).toBe(true);
    }
  });

  it('keeps every other field of the entry', () => {
    const fixed = coverFix([oval], { y: 33, zoom: 0.9, contrast: 1.1 } as ArtEntry);
    expect((fixed as { contrast?: number }).contrast).toBe(1.1);
  });
});
