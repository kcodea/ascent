import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { cardsOf, chips, markChanged, renderIndex, renderUpdate, rich, SECTION_TYPES, updatesFor, type Section } from '../scripts/updates.mjs';
import { ART_MANIFEST } from './artManifest';
import { pieceAt, restOf, sceneOffset, seqProgress } from './scroll';

const SITE = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REPO = resolve(SITE, '../..');
const read = (path: string): string => readFileSync(resolve(REPO, path), 'utf8');
const all = updatesFor({ drafts: true });
const section = (slug: string, match: (s: Section) => boolean): Section => all.find((u) => u.slug === slug)!.sections.find(match)!;
/** Source text with TypeScript's quoting taken out, so a card's words can be looked up in it. */
const words = (path: string): string => read(path).replace(/\\'/g, "'");

describe('update pages', () => {
  it('a draft is left out unless it is asked for', () => {
    expect(all.length).toBeGreaterThan(0);
    expect(updatesFor({ drafts: false }).every((u) => u.live)).toBe(true);
    for (const u of all) expect(/name="robots" content="noindex"/.test(renderUpdate(u))).toBe(!u.live);
  });

  it('only a preview deploy carries drafts', () => {
    expect(read('scripts/site-deploy.mjs')).toMatch(/plan\.branch === 'preview'\) process\.env\.SITE_DRAFTS = '1';\s*else delete process\.env\.SITE_DRAFTS;/);
  });

  for (const u of all) {
    describe(u.slug, () => {
      const html = renderUpdate(u);

      it('every section has a layout, and every in-page link lands on one', () => {
        for (const s of u.sections) expect(SECTION_TYPES).toContain(s.type);
        for (const [, id] of html.matchAll(/href="#([\w-]+)"/g)) expect(html, id).toContain(`id="${id}"`);
        const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
        expect(new Set(ids).size).toBe(ids.length);
      });

      it('every picture is in the art manifest or in public', () => {
        for (const [, path] of [...html.matchAll(/(?:src="|url\(')(\/[^"']+\.(?:webp|png|jpg|svg))/g)]) {
          const known = path.startsWith('/art/') ? path.slice(5) in ART_MANIFEST : existsSync(resolve(SITE, `public${path}`));
          expect(known, path).toBe(true);
        }
      });

      it('a pasted link shows the update\'s own picture, light enough for a chat app to load', () => {
        expect(html).toContain(`property="og:image" content="https://projectascent.app/share/${u.slug}.jpg"`);
        expect(statSync(resolve(SITE, `public/share/${u.slug}.jpg`)).size).toBeLessThan(200 * 1024);
      });

      it('reads the way the game does: no dashes for commas, no native tooltips, no retired words', () => {
        const text = html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, ' ');
        expect(text).not.toMatch(/[—–]|--/);
        expect(text).not.toMatch(/recruit phase|\boath\b/i);
        expect(text).not.toMatch(/\*\*|==|\{\w+\}|undefined|NaN/);
        expect(html).not.toMatch(/ title="/);
      });
    });
  }

  it('the index lists them all', () => {
    const html = renderIndex(all);
    for (const u of all) expect(html).toContain(`href="/patch-notes/${u.slug}"`);
    expect(html, 'the newest update is its picture').toContain(`/share/${all[0].slug}.jpg"`);
  });
});

describe('Shards & Stories says what the game says', () => {
  const slug = 'shards-and-stories';
  const items = (key: string): { id: string; text: string; ancients?: { ancient: string; text: string }[] }[] => section(slug, (s) => s.key === key).items as never;

  it('the Awakenings and the legends', () => {
    const minions = words('packages/content/src/cards/heroMinions.ts') + words('packages/content/src/nexus.ts');
    expect(items('core')).toHaveLength(8);
    expect(items('legend')).toHaveLength(12);
    for (const it of items('legend')) expect(minions, it.id).toContain(it.text);
    // An Awakening's X is a live number in the game.
    for (const it of items('core')) expect(minions.replace('${SPELLBOUND_EVERY}', '2').replace(/\{\w+\}/g, 'X'), it.id).toContain(it.text);
  });

  it('every Shard on the Tier slider, number for number', () => {
    const src = words('packages/content/src/nexus.ts');
    const items = (section(slug, (s) => s.type === 'tiers').groups as { items: { id: string; name: string; cost: number; text: string; num?: number[] }[] }[]).flatMap((g) => g.items);
    expect(items).toHaveLength(9);
    for (const it of items) {
      const row = src.split('\n').find((l) => l.includes(`shard('${it.id}',`))!;
      expect(row).toContain(`'${it.name.replace(' Shard', '')}', ${it.cost},`);
      if (!it.num) continue; // Surge counts Shards, not Tiers
      expect(row, it.id).toContain(it.text);
      const list = row.match(/, \[([\d, ]+)\]/);
      const late = row.match(/late\((\d+), (\d+), (\d+), (\d+)\)/);
      const num = list ? list[1].split(', ').map(Number) : [late![1], late![1], late![1], ...late!.slice(2)].map(Number);
      expect(it.num, it.id).toEqual(num);
    }
    expect(src).toContain('export const SURGE_PER = 2;');
    expect(src).toContain('const late = (n: number, four: number, five: number, six: number): readonly number[] => [n, n, n, four, five, six];');
  });

  it('the new heroes\' Ancients', () => {
    const game = words('packages/sim/src/ancients.ts');
    for (const id of ['shard-weaver', 'storyteller']) for (const a of section(slug, (s) => s.id === id).ancients as { text: string }[]) expect(game).toContain(a.text);
  });

  const returning = section(slug, (s) => s.type === 'heroes').items as {
    id: string; name: string; quote: string; power: { name: string; text: string; cost?: number }; ancients: { ancient: string; text: string }[];
    moment: { pieces: { name: string; sub?: string }[]; next?: { name: string }[] };
  }[];

  it('every returning hero power, word for word, and only real cards in the demos', () => {
    const src = words('packages/sim/src/heroes.ts');
    for (const h of returning) {
      const at = src.indexOf(`    id: '${h.id}',`);
      const def = src.slice(at, src.indexOf('\n  },\n', at));
      expect(def, h.id).toContain(`name: '${h.name}'`);
      expect(def, h.id).toContain(`blurb: '${h.quote}'`);
      expect(def, h.id).toContain(`name: '${h.power.name}'`);
      // Fibbsy's price is a number on the power, not a word in its text.
      expect(def, h.id).toContain(`text: '${h.power.text.replace(' for **1 Gold**', '')}'`);
    }
    const dragons = words('packages/content/src/cards/set2/dragons.ts') + words('packages/content/src/cards/set6/dragons.ts');
    for (const p of returning.find((h) => h.id === 'tiff')!.moment.pieces) expect(dragons, p.name).toContain(`name: '${p.name}'`);
  });

  it('every returning hero names two of its Ancients', () => {
    expect(returning).toHaveLength(6);
    for (const it of returning) expect(new Set(it.ancients.map((a) => a.ancient)).size, it.id).toBe(2);
  });

  it('the hero balance: every hero\'s numbers and Ancient, word for word', () => {
    const heroes = words('packages/sim/src/heroes.ts');
    const game = words('packages/sim/src/ancients.ts');
    const sec = section(slug, (s) => s.id === 'hero-balance');
    const changed = (sec.notes as string[]).flatMap(cardsOf) as unknown as { now: { id: string; armor: number; x: string } }[];
    expect(changed).toHaveLength(8);
    for (const { now } of changed) {
      const at = heroes.indexOf(`    id: '${now.id}',`);
      const def = heroes.slice(at, heroes.indexOf('\n  },\n', at));
      expect(def, now.id).toContain(`armor: ${now.armor},`);
      expect(def.replace(/\\"/g, '"'), now.id).toContain(now.x);
    }
    for (const p of sec.pairs as { hero: string; text: string }[]) expect(game, p.hero).toContain(p.text);
    expect(chips(cardsOf('2026-12-30-hero-balance').find((c) => c.now.n === 'Hunch')!).join('')).toContain('Armor <s>25</s> <b>15</b>');
  });

  it('goes live only once the heroes and Undead on it are in the game, or while it says it is coming soon', () => {
    const update = all.find((u) => u.slug === slug)!;
    const live = update.live && !update.soon;
    if (update.soon) expect(renderUpdate(update)).toContain(update.soon);
    const game = words('packages/sim/src/ancients.ts');
    const undead = words('packages/content/src/cards/set6/undead.ts');
    const heroes = returning.every((it) => it.ancients.every((a) => game.includes(a.text)));
    const roster = section(slug, (s) => s.id === 'undead').arriving as { name: string; text: string }[];
    if (live) expect({ heroes, undead: roster.every((c) => undead.includes(`name: '${c.name}'`)) }).toEqual({ heroes: true, undead: true });
  });
});

describe('painted scenes', () => {
  const css = read('apps/site/src/styles/patch.css');
  it('a layer has room to slide without showing its own edge, and a framed painting cannot push out over its frame', () => {
    expect(css).toMatch(/\.layer \{[^}]*--bleed:[^}]*height: calc\(100% \+ var\(--bleed\) \+ var\(--under, 0px\)\)/);
    expect(css).toMatch(/\.band \.layer \{ --under:/);
    expect(css).toMatch(/\.shelf__item \.layer \{ --bleed:[^}]*--under:/);
    for (const frame of ['spot', 'hero']) expect(css).toContain(`.${frame}__window { display: flow-root;`);
  });
});

describe('what the page asks of a phone', () => {
  const css = read('apps/site/src/styles/patch.css');
  it('a painted layer sends a phone the strip it shows, cut where the stylesheet looks', () => {
    const art = JSON.parse(read('apps/site/src/artManifest.json')) as Record<string, { cut?: number[] }>;
    const cuts = [...all.map(renderUpdate).join('').matchAll(/srcset="\/art\/(patch\/(\w+)-(\d)-phone\.webp)"/g)];
    expect(cuts.length).toBeGreaterThan(3);
    for (const [, key, place, i] of cuts) {
      const at = new RegExp(`\\.scene__art--${place} \\.layer--${i} \\{ object-position: (\\d+)%`).exec(css);
      expect(art[key]?.cut, key).toEqual([960, at ? Number(at[1]) / 100 : 0.5]);
    }
  });
  it('a scene far off screen holds no moving layers and no paintings', () => {
    expect(css).toMatch(/\.is-far \[data-shift\] \{ animation: none; \}/);
    expect(css).toMatch(/\.is-far :is\(\.layer, \.drift, \.sky img\) \{ visibility: hidden; \}/);
  });
});

describe('text and numbers', () => {
  it('escapes before it marks up', () => {
    expect(rich('<i> **a** ==b==')).toBe('&lt;i&gt; <b>a</b> <span class="flagged">b</span>');
  });
  it('marks only the words that changed', () => {
    expect(markChanged('give **2** minions +10/+10', 'give a minion +10/+10')).toBe('give <mark>2 minions</mark> +10/+10');
  });
  it('shows each figure a card changed', () => {
    const gulaag = cardsOf('2026-12-28-undead-balance').find((c) => c.now.n === 'Gulaag')!;
    expect(chips(gulaag).join('')).toContain('<s>1/1</s> <b>4/3</b>');
  });
});

describe('scroll depth', () => {
  it('a scene is centred at 0 and clamped far away', () => {
    expect(sceneOffset(1000, 800, 1000, 800)).toBe(0);
    expect(sceneOffset(99999, 800, 0, 800)).toBe(1.6);
  });
  it('the pinned pieces go one by one and all land before the end', () => {
    expect(seqProgress(0, 800, 1000, 3000)).toBe(0);
    expect(seqProgress(9000, 800, 1000, 3000)).toBe(1);
    expect(pieceAt(0, 0, 6)).toBe(0);
    expect(pieceAt(0.2, 0, 6)).toBeGreaterThan(pieceAt(0.2, 1, 6));
    for (let i = 0; i < 6; i++) expect(pieceAt(0.86, i, 6)).toBe(1);
    expect(new Set([0, 1, 2, 3, 4, 5].map((i) => JSON.stringify(restOf(i, 6)))).size).toBe(6);
  });
});

describe('patch.css', () => {
  const css = read('apps/site/src/styles/patch.css').replace(/\/\*[\s\S]*?\*\//g, '');
  it('takes every colour from the tokens', () => expect(css).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i));
  it('moves only with motion allowed', () => {
    const outside = css.replace(/@media \(prefers-reduced-motion: no-preference\) \{[\s\S]*?\n\}/g, '');
    expect(outside).not.toMatch(/animation(-name)?\s*:/);
  });
  it('has a tone for every section', () => {
    for (const u of all) for (const s of u.sections) if (s.tone !== 'plain') expect(css, s.tone).toContain(`.tone-${s.tone} {`);
  });
});
