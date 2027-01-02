import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CARD_INDEX, poolFor, RUNE_INDEX, runeOfferedIn, SETS, type SetId } from '@game/content';
import { COSMETICS } from '@game/progression';
import { createRun, poolOf } from '@game/sim';

/**
 * The preload PLAN (art pop-in fix 2026-09-29): which art goes in which lane. Pins the three things the fix rests
 * on — the chrome lane is ordered title → shop → hand and skips tribes no live set uses; a pool's art is queued
 * tier-first; and the run plan reads the run's PINNED pool (`poolOf(run)`), never another set's.
 */
const calls = vi.hoisted(() => [] as { lane: string; urls: string[] }[]);
vi.mock('./artPreload', () => ({
  requestArtList: (urls: Iterable<string | undefined>, lane: string) => {
    calls.push({ lane, urls: [...urls].filter((u): u is string => !!u) });
  },
  requestMaskArt: () => {},
  requestHeldArtList: () => {},
}));

import { __resetPreloadPlan, poolArtOrder, preloadBootArt, preloadRunArt, splitBackdrops, splitCardArt, splitPublicArt, splitRuneArt, startBackgroundArt } from './preloadPlan';
import { ART_URL_GROUPS, artFor } from './art';

beforeEach(() => { calls.length = 0; __resetPreloadPlan(); });

/** Pictures worn by cards in no pool. An archived Season 1 fork (Deathsayer) wears its base card's picture, and an old board
 *  can still show it, so that picture loads with the live ones although an unplayable set owns the base card. */
const poollessArt = (): string[] => {
  const pooled = new Set((Object.keys(SETS) as SetId[]).flatMap((id) => poolFor(id).all.map((c) => c.id)));
  return Object.keys(CARD_INDEX).filter((id) => !pooled.has(id)).map((id) => artFor(id)).filter((u): u is string => !!u);
};

describe('splitPublicArt', () => {
  const list = [
    'playingboard.webp', 'board.jpg', 'cursors/gauntlet_open.svg', 'frames/cardplate-beast.webp',
    'frames/cardplate-mech.webp', 'frames/milestone-atk-1.webp', 'frames/milestone-atk-3.webp', 'frames/minion/gilded-beast.webp',
    'frames/minion/outline.webp', 'frames/minion/shadow-gilded.webp', 'frames/minion/shadow-silver.webp',
    'frames/minion/silver-beast-dragon.webp', 'frames/minion/silver-beast.webp', 'frames/minion/silver-mech.webp',
    'frames/taunt/gilded-beast.webp', 'frames/taunt/outline.webp', 'frames/taunt/shadow-silver.webp', 'frames/taunt/silver-beast-dragon.webp',
    'frames/taunt/silver-beast.webp', 'frames/taunt/silver-mech.webp',
    'frames/tier/gilded-1.webp', 'frames/tier/silver-1.webp', 'frames/title-logo.png', 'fx/burst-blue.png', 'homescreen.webp', 'medallions/echo.webp',
  ];
  /** Drop the BASE_URL prefix ('/' under test, './' in the build). */
  const strip = (xs: string[]): string[] => xs.map((u) => u.replace(/^\.?\//, ''));

  it('orders the chrome lane title → shop → hand, and leaves gilded / milestone / FX art to a later lane', () => {
    const { chrome, rest } = splitPublicArt(list);
    const c = strip(chrome);
    expect(c.indexOf('homescreen.webp')).toBeLessThan(c.indexOf('playingboard.webp'));
    expect(c.indexOf('frames/title-logo.png')).toBeLessThan(c.indexOf('frames/minion/silver-beast.webp'));
    expect(c.indexOf('frames/minion/silver-beast.webp')).toBeLessThan(c.indexOf('frames/cardplate-beast.webp'));
    // the layered oval (2026-12-01): the silver ring, its inner shadow and the glow-rim outline are shop chrome
    expect(c).toContain('frames/minion/shadow-silver.webp');
    expect(c).toContain('frames/minion/outline.webp');
    expect(c).toContain('frames/tier/silver-1.webp');
    // the built Taunt shield (2026-12-01): the silver single-tribe looks, their shadow and outline are shop chrome
    for (const f of ['frames/taunt/silver-beast.webp', 'frames/taunt/shadow-silver.webp', 'frames/taunt/outline.webp']) expect(c).toContain(f);
    expect(c.indexOf('medallions/echo.webp')).toBeLessThan(c.indexOf('frames/cardplate-beast.webp'));
    expect(c).toContain('frames/milestone-atk-1.webp');
    for (const later of ['frames/tier/gilded-1.webp', 'frames/minion/gilded-beast.webp', 'frames/minion/shadow-gilded.webp', 'frames/minion/silver-beast-dragon.webp', 'frames/milestone-atk-3.webp', 'fx/burst-blue.png', 'frames/taunt/gilded-beast.webp', 'frames/taunt/silver-beast-dragon.webp', 'board.jpg']) {
      expect(strip(rest), later).toContain(later);
      expect(c).not.toContain(later);
    }
  });

  it('a per-tribe frame for a tribe no live set uses is not chrome', () => {
    const { chrome, rest } = splitPublicArt(list, new Set(['beast', 'neutral']));
    expect(chrome.some((u) => u.endsWith('frames/minion/silver-mech.webp'))).toBe(false);
    expect(chrome.some((u) => u.endsWith('frames/cardplate-mech.webp'))).toBe(false);
    expect(chrome.some((u) => u.endsWith('frames/taunt/silver-mech.webp'))).toBe(false);
    expect(rest.some((u) => u.endsWith('frames/minion/silver-mech.webp'))).toBe(true);
    expect(chrome.some((u) => u.endsWith('frames/minion/silver-beast.webp'))).toBe(true);
  });
});

describe('poolArtOrder', () => {
  it('queues the early tiers first, lowest tier first, each art once', () => {
    const cards = poolFor('set2').all;
    const { early, rest } = poolArtOrder(cards, 2);
    const tierOf = new Map<string, number>();
    for (const c of cards) { const u = artFor(c.id); if (u && !tierOf.has(u)) tierOf.set(u, c.tier); }
    expect(early.length).toBeGreaterThan(20);
    expect(early.every((u) => (tierOf.get(u) ?? 99) <= 2)).toBe(true);
    const tiers = [...early, ...rest].map((u) => tierOf.get(u)!);
    expect([...tiers].sort((a, b) => a - b)).toEqual(tiers); // tier-ascending overall
    expect(new Set([...early, ...rest]).size).toBe(early.length + rest.length); // no duplicate fetches
  });
});

describe('preloadRunArt', () => {
  it("queues exactly the run's pinned pool — early tiers in `early`, the rest in `set` — and nothing from another set", () => {
    const ids = Object.keys(SETS) as SetId[];
    for (const setId of ids) {
      __resetPreloadPlan();
      calls.length = 0;
      const run = createRun(7, undefined, undefined, undefined, setId);
      preloadRunArt(run);
      const queued = new Set(calls.flatMap((c) => c.urls));
      const expected = new Set(poolOf(run).all.map((c) => artFor(c.id)).filter((u): u is string => !!u));
      expect(queued, setId).toEqual(expected);
      expect(calls.map((c) => c.lane)).toEqual(['early', 'set']);
      const early = new Set(calls[0]!.urls);
      for (const c of poolOf(run).all) {
        const u = artFor(c.id);
        if (u && c.tier <= 2) expect(early.has(u), `${setId} ${c.id}`).toBe(true);
      }
    }
  });

  it('re-plans only when the set, tribes or tier move (a shop roll queues nothing)', () => {
    const run = createRun(7);
    preloadRunArt(run);
    const n = calls.length;
    preloadRunArt({ ...run });
    expect(calls.length).toBe(n);
    preloadRunArt({ ...run, tier: 3 });
    expect(calls.length).toBe(n + 2);
    // One tier past the tavern counts as early.
    const early = new Set(calls[n]!.urls);
    const t4 = poolOf(run).all.find((c) => c.tier === 4 && artFor(c.id));
    expect(t4 && early.has(artFor(t4.id)!)).toBe(true);
  });
});

describe('preloadBootArt: the loading gate (owner 2026-09-30: "i think id rather load everything")', () => {
  const liveSets = (Object.keys(SETS) as SetId[]).filter((id) => SETS[id].enabled);
  const offSets = (Object.keys(SETS) as SetId[]).filter((id) => !SETS[id].enabled);
  const artsOf = (setId: SetId): string[] => poolFor(setId).all.map((c) => artFor(c.id)).filter((u): u is string => !!u);

  it('gates on every image a live-set session can show, all in decoded lanes ahead of the audio bank', () => {
    const gate = preloadBootArt();
    const g = new Set(gate);
    expect(gate.length).toBe(g.size); // deduped
    for (const id of liveSets) for (const u of artsOf(id)) expect(g.has(u), `${id} card art ${u}`).toBe(true);
    for (const group of ['hero', 'power', 'equipment', 'quest', 'ancient', 'mode', 'rank'] as const) {
      for (const u of Object.values(ART_URL_GROUPS[group])) expect(g.has(u), `${group} ${u}`).toBe(true);
    }
    const backdrop = (p: string): boolean => /^backdrop-(?!thumb-)/.test(p); // only the one in use (below)
    for (const p of __PUBLIC_ART__.filter((x) => !backdrop(x))) expect(g.has(`${import.meta.env.BASE_URL}${p}`), p).toBe(true);
    // Every gated URL was queued in a lane the pipe drains BEFORE audio: the gate never waits behind the SFX bank.
    const lanesOf = new Map<string, Set<string>>();
    for (const c of calls) for (const u of c.urls) (lanesOf.get(u) ?? lanesOf.set(u, new Set()).get(u)!).add(c.lane);
    for (const u of gate) expect([...lanesOf.get(u)!].some((l) => l === 'chrome' || l === 'early' || l === 'set'), u).toBe(true);
  });

  it("waits for hero skins and my own minion skins; everyone else's come behind it (R-PERF-GAME-ART-HOLD-01)", () => {
    const skins = COSMETICS.filter((c) => c.category === 'minion_skin' && ART_URL_GROUPS.skin[c.assets.art!]);
    const mine = ART_URL_GROUPS.skin[skins[0]!.assets.art!]!;
    const g = new Set(preloadBootArt([], false, new Set([mine])));
    const idle = new Set(calls.filter((c) => c.lane === 'idle').flatMap((c) => c.urls));
    expect(g.has(mine)).toBe(true);
    expect(skins.length).toBeGreaterThan(500);
    for (const s of skins.slice(1)) {
      const u = ART_URL_GROUPS.skin[s.assets.art!]!;
      if (u === mine) continue;
      expect(g.has(u), u).toBe(false);
      expect(idle.has(u), `${u} still loads in the background`).toBe(true);
    }
    for (const c of COSMETICS.filter((x) => x.category === 'hero_skin')) { const u = ART_URL_GROUPS.skin[c.assets.art!]; if (u) expect(g.has(u), u).toBe(true); }
  });

  it('waits for the backdrop on the table, never the others, and keeps the Settings previews', () => {
    const list = ['/backdrop-castle.webp', '/backdrop-temple.webp', '/backdrop-temple-sm.webp', '/backdrop-thumb-temple.webp', '/board.webp'];
    expect(splitBackdrops(list, new Set(['/backdrop-castle.webp']))).toEqual({
      gated: ['/backdrop-castle.webp', '/backdrop-thumb-temple.webp', '/board.webp'], other: ['/backdrop-temple.webp', '/backdrop-temple-sm.webp'],
    });
  });

  it('always gates tokens, Rubies and gifts (they live in no pool, every set can make them)', () => {
    const g = new Set(preloadBootArt());
    const inAnyPool = new Set((Object.keys(SETS) as SetId[]).flatMap((id) => poolFor(id).all.map((c) => c.id)));
    let checked = 0;
    for (const id of Object.keys(CARD_INDEX)) {
      const u = artFor(id);
      if (!u || inAnyPool.has(id)) continue;
      expect(g.has(u), id).toBe(true);
      checked++;
    }
    expect(checked).toBeGreaterThan(20);
  });

  it("leaves the cards only an unplayable set owns behind the gate, in `idle` (the Collection's set picker)", () => {
    const g = new Set(preloadBootArt());
    const idle = new Set(calls.filter((c) => c.lane === 'idle').flatMap((c) => c.urls));
    const liveArt = new Set([...liveSets.flatMap(artsOf), ...poollessArt()]);
    let behind = 0;
    for (const id of offSets) {
      for (const u of artsOf(id)) {
        if (liveArt.has(u)) continue; // carried over into a live set: gated
        expect(g.has(u), u).toBe(false);
        expect(idle.has(u), u).toBe(true);
        behind++;
      }
    }
    if (offSets.length) expect(behind).toBeGreaterThan(0);
    for (const u of idle) expect(g.has(u), u).toBe(false);
  });

  it("covers the saved run's set too when it is not a live one", () => {
    const off = offSets[0];
    if (!off) return;
    const g = new Set(preloadBootArt([off]));
    for (const u of artsOf(off)) expect(g.has(u), u).toBe(true);
  });

  it('a rune offered only in unplayable sets waits behind the gate; every other rune file is gated', () => {
    const gated = new Set<SetId>(liveSets);
    const { gated: rg, other } = splitRuneArt(gated);
    expect(rg.length + other.length).toBe(Object.keys(ART_URL_GROUPS.rune).length);
    const url = (id: string): string => ART_URL_GROUPS.rune[id]!;
    for (const [id, def] of Object.entries(RUNE_INDEX)) {
      if (!ART_URL_GROUPS.rune[id]) continue;
      // The forge's own set rule, never `def.sets` alone: a set may take or refuse a rune by id (Cascades does both).
      const live = [...gated].some((s) => runeOfferedIn(def, s));
      expect(live ? rg.includes(url(id)) : other.includes(url(id)), id).toBe(true);
    }
  });

  it('splitCardArt places every bundled card image exactly once', () => {
    const { gated, other } = splitCardArt(new Set<SetId>(liveSets));
    const all = [...Object.values(ART_URL_GROUPS.minion), ...Object.values(ART_URL_GROUPS.spell)];
    expect([...gated, ...other].sort()).toEqual([...all].sort());
  });
});

describe('preloadBootArt on a PHONE (owner 2026-10-18: "the iPhone crashes a lot"; phone-only relaxation approved)', () => {
  const liveSets = (Object.keys(SETS) as SetId[]).filter((id) => SETS[id].enabled);
  const offSets = (Object.keys(SETS) as SetId[]).filter((id) => !SETS[id].enabled);

  it('gates on the title + menu art only, and queues nothing else until the gate opens', () => {
    const gate = preloadBootArt([], true);
    const g = new Set(gate);
    for (const u of Object.values(ART_URL_GROUPS.mode)) expect(g.has(u), `mode ${u}`).toBe(true);
    for (const u of Object.values(ART_URL_GROUPS.rank)) expect(g.has(u), `rank ${u}`).toBe(true);
    for (const u of Object.values(ART_URL_GROUPS.hero)) expect(g.has(u), `hero ${u}`).toBe(false);
    expect(gate.length).toBeLessThan(100);
    expect(calls.every((c) => c.lane === 'chrome')).toBe(true);
  });

  it("streams hero select first, then the shop; never prefetches another set's cards", () => {
    preloadBootArt([], true);
    calls.length = 0;
    startBackgroundArt();
    const firstEarly = calls.find((c) => c.lane === 'early');
    expect(firstEarly?.urls).toEqual(Object.values(ART_URL_GROUPS.hero));
    const queued = new Set(calls.flatMap((c) => c.urls));
    const liveIds = new Set(liveSets.flatMap((id) => poolFor(id).all.map((c) => c.id)));
    const liveArt = new Set([...[...liveIds].map((id) => artFor(id)), ...poollessArt()]); // a Season 1 fork wears its base card's picture
    for (const id of offSets) {
      for (const c of poolFor(id).all) {
        const u = artFor(c.id);
        if (u && !liveArt.has(u)) expect(queued.has(u), `${id} ${c.id}`).toBe(false);
      }
    }
    calls.length = 0;
    startBackgroundArt(); // once only
    expect(calls).toEqual([]);
  });

  it('desktop is unchanged: the full plan queues everything up front, so the background start is a no-op', () => {
    preloadBootArt([], false);
    calls.length = 0;
    startBackgroundArt();
    expect(calls).toEqual([]);
  });
});
