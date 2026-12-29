/**
 * THE GILD GUARD (Cascades): a card marked `noGild` ("This card can't be Gilded", Triple Seeker) is never Gilded.
 *
 * Every place a board, hand or Shop body BECOMES Gilded asks one function, `canBeGilded` (@game/core): the Shop's
 * `gildMinion` / `markGilded`, the triple scan, the Gilded grants and Discovers, and combat's own Gilds. This file
 *  1. ENUMERATES those places from the source (a new write of `golden = true` fails here until it is listed and guarded),
 *  2. drives each one with a Triple Seeker and checks it stays plain (and that a plain body next to it still Gilds).
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { canBeGilded, combatSide, makeRng, simulate, type BoardMinion, type CombatResult } from '@game/core';
import { CARD_INDEX } from '@game/content';
import { ANCIENT_IDS, CONFIG, ancientAfterCombat, createRun, reduce, type Action, type BoardCard, type RunState, type ShopCard } from './index';
import { createVersusRun } from './versus/run';
import { gainGold, gildMinion, grantMinionToHandOrBoard, markGilded, queueDiscover } from './recruit';
import { pickedRun } from './ancientProcs.testkit';

const SEEKER = 'n2_tripleseeker';
const TRIBES = ['kobold', 'dragon', 'beast', 'demon', 'dwarf'] as const;
const PLAIN = Object.values(CARD_INDEX).filter((c) => !c.spell && !c.token && !c.duos && !c.ruby && !c.universalTribe && c.tribe === 'neutral' && !c.tribe2 && c.effects.length === 0 && c.keywords.length === 0 && !c.quest)
  .map((c) => c.id).filter((id) => !['sylus', 'chronos', 'yazzus', 'drummer', 'uron', 'zyff'].includes(id) && !id.startsWith('hm_'));

const card = (id: string, uid: string, over: Partial<BoardCard> = {}): BoardCard => {
  const c = CARD_INDEX[id]!;
  return { uid, cardId: id, tribe: c.tribe, attack: c.attack, health: c.health, keywords: [...c.keywords], golden: false, ...over } as BoardCard;
};
/** A CASCADES run (Set 5): Triple Seeker is a Cascades card, so the pool-drawing cases (a Gilded Discover, Golden Splinter) need its pool. */
const run = (board: BoardCard[] = [], hand: BoardCard[] = [], over: Partial<RunState> = {}): RunState =>
  ({ ...createRun(11, 'warden', 'ascent', CONFIG.defaultLine, 'set5'), tribes: [...TRIBES], phase: 'recruit', tier: 6, embers: 60, discover: undefined, discoverQueue: undefined, board, hand, ...over } as RunState);
const act = (s: RunState, a: Action): RunState => reduce(s, a);
const gilded = (s: RunState): BoardCard[] => [...s.board, ...s.hand].filter((c) => c.golden);

describe('the rule itself', () => {
  it('Triple Seeker is the card that cannot be Gilded; an ordinary minion can', () => {
    expect(CARD_INDEX[SEEKER]!.noGild).toBe(true);
    expect(canBeGilded(CARD_INDEX[SEEKER])).toBe(false);
    expect(canBeGilded(CARD_INDEX[PLAIN[0]!])).toBe(true);
    expect(canBeGilded(undefined)).toBe(true);
  });
});

// ── 1. The enumeration ──────────────────────────────────────────────────────────────────────────────────────────
describe('every write of the Gilded flag is a known, guarded entry point', () => {
  const ROOT = fileURLToPath(new URL('../../', import.meta.url)); // packages/
  const SKIP = /(\.test\.ts|\.testkit\.ts)$|[\\/](docbot|balance)[\\/]/; // tests, kits, and the harnesses that author boards
  const files = (dir: string): string[] => readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : p.endsWith('.ts') && !SKIP.test(p) ? [p] : [];
  });
  /** A line that MAKES something Gilded: it writes `golden = true` / `golden: true` and is not merely carrying a
   *  body that is already Gilded across a boundary (`x.golden ? { golden: true } : {}`, `if (m.golden) o.golden = true`). */
  const WRITE = /\bgolden\s*(=|:)\s*true\b/;
  const CARRY = /\.golden\s*(\?|\)|=== true\))/;
  const found: Record<string, number> = {};
  const sources: Record<string, string> = {};
  for (const dir of ['core/src', 'sim/src']) {
    for (const f of files(join(ROOT, dir))) {
      const text = readFileSync(f, 'utf8');
      const n = text.split('\n').map((l) => l.replace(/\/\/.*$/, '')).filter((l) => !/^\s*(\*|\/\*)/.test(l) && WRITE.test(l) && !CARRY.test(l)).length;
      if (n > 0) { const key = relative(ROOT, f).replace(/\\/g, '/'); found[key] = n; sources[key] = text; }
    }
  }

  /** file → how many lines write the flag, and what they are. Adding a Gild source? Route it through `canBeGilded`
   *  (or the Shop's `markGilded` / `gildMinion`), then list it here and add a case below. */
  const ENTRY_POINTS: Record<string, { writes: number; what: string }> = {
    'core/src/combat/simulate.ts': { writes: 4, what: 'Indy x Time (right-most), Cindy x War (left-most), Braum x Death (hand grant), Flash x Fortune (claimed copies)' },
    'core/src/effects/factories.ts': { writes: 1, what: 'Auric Runemaster in combat (battlecryGildTarget)' },
    'sim/src/recruit.ts': { writes: 2, what: 'markGilded (the one Shop write: gildMinion, Golden Touch, Gilded tokens, the Ancients keeps) and the Golden Splinter grant' },
    'sim/src/reducer.ts': { writes: 1, what: 'the triple merge (its scan and Gildmaster\'s pair scan skip a noGild card)' },
    'sim/src/ancients.ts': { writes: 3, what: 'the Gilded Discover specs of Braum x Fortune, the Storyteller x Genesis and Runesmith x Genesis (the Gilded Discover pool skips a noGild card)' },
  };

  it('the list of files that write the flag is exactly the pinned one', () => {
    expect(found).toEqual(Object.fromEntries(Object.entries(ENTRY_POINTS).map(([f, e]) => [f, e.writes])));
  });
  it('each of those files goes through the guard', () => {
    for (const f of Object.keys(ENTRY_POINTS)) expect(/\b(canBeGilded|markGilded)\(/.test(sources[f]!), `${f} reads the Gild guard`).toBe(true);
  });
});

// ── 2. The Shop ─────────────────────────────────────────────────────────────────────────────────────────────────
describe('Shop: nothing Gilds a Triple Seeker', () => {
  it('gildMinion and markGilded leave it alone, and still Gild a plain minion', () => {
    const s = run();
    const seeker = card(SEEKER, 'x');
    gildMinion(seeker, s);
    expect(markGilded(seeker)).toBe(false);
    expect(seeker).toMatchObject({ golden: false, attack: 3, health: 3 });
    const plain = card(PLAIN[0]!, 'p');
    gildMinion(plain, s);
    expect(plain.golden).toBe(true);
    expect(markGilded(card(PLAIN[0]!, 'q'))).toBe(true);
  });

  it('three copies do not combine (the triple scan)', () => {
    const s = act(run([card(SEEKER, 'a'), card(SEEKER, 'b'), card(PLAIN[0]!, 'poke')], [card(SEEKER, 'c')]), { type: 'sell', uid: 'poke' });
    expect([...s.board, ...s.hand].filter((c) => c.cardId === SEEKER)).toHaveLength(3);
    expect(gilded(s)).toHaveLength(0);
  });

  it('Golden Touch never picks its offer', () => {
    const touch = Object.values(CARD_INDEX).find((d) => d.effects.some((e) => e.do === 'spellGildRandomTavern'))!;
    const shop: ShopCard[] = [{ uid: 's1', cardId: SEEKER, cost: 3 } as ShopCard];
    const s = act({ ...run([], [card(touch.id, 'gt')]), shop }, { type: 'play', uid: 'gt', toIndex: 0 });
    expect(s.shop.find((o) => o.uid === 's1')?.golden ?? false).toBe(false);
  });

  it('Auric Runemaster aimed at it does nothing; aimed at a plain minion it Gilds', () => {
    const on = (target: string): RunState => {
      const opened = act(run([card(SEEKER, 'seek'), card(PLAIN[0]!, 'plain')], [card('dw_runemaster', 'rm')]), { type: 'play', uid: 'rm' });
      expect(opened.pendingTarget?.uid, 'the aim picker opened').toBe('rm');
      return act(opened, { type: 'battlecryTarget', targetUid: target });
    };
    expect(gilded(on('seek'))).toHaveLength(0);
    expect(gilded(on('plain')).map((c) => c.uid)).toEqual(['plain']);
  });

  it('a Gilded grant of it arrives plain (grantMinionToHandOrBoard)', () => {
    const s = run();
    const got = grantMinionToHandOrBoard(s, CARD_INDEX[SEEKER]!, true);
    expect(got).toMatchObject({ golden: false, attack: 3, health: 3 });
    expect(grantMinionToHandOrBoard(s, CARD_INDEX[PLAIN[0]!]!, true).golden).toBe(true);
  });

  it('a Gilded Discover never offers it; a plain Discover of the same tier does', () => {
    const tier = CARD_INDEX[SEEKER]!.tier;
    const offered = (golden: boolean): boolean => {
      for (let seed = 1; seed <= 400; seed++) {
        const s = run([], [], { rngCursor: seed * 7919 });
        queueDiscover(s, { kind: 'minion', tier, exactTier: tier, ...(golden ? { golden: true } : {}) });
        if ((s.discover ?? []).includes(SEEKER)) return true;
      }
      return false;
    };
    expect(offered(false), 'it is in the plain pool').toBe(true);
    expect(offered(true), 'never in a Gilded Discover').toBe(false);
  });

  it('Golden Splinter never hands out a Gilded one', () => {
    const tier = CARD_INDEX[SEEKER]!.tier;
    const got = new Set<string>();
    for (let seed = 1; seed <= 400; seed++) {
      const s = run([], [], { rngCursor: seed * 104729, embers: 0, runeGoldenSplinter: { at: 1, tier } });
      gainGold(s, 1);
      for (const c of s.hand) { expect(c.golden).toBe(true); got.add(c.cardId); }
    }
    expect(got.size, 'the rune paid across the pool').toBeGreaterThan(3);
    expect(got.has(SEEKER)).toBe(false);
  });
});

// ── 3. Combat, and what combat brings home ──────────────────────────────────────────────────────────────────────
describe('combat: nothing Gilds a Triple Seeker', () => {
  const bm = (uid: string, cardId: string, over: Partial<BoardMinion> = {}): BoardMinion => {
    const d = CARD_INDEX[cardId]!;
    return { uid, sourceUid: uid, cardId, attack: d.attack, health: 5000, keywords: [...d.keywords], golden: false, ...over } as unknown as BoardMinion;
  };
  const fight = (p: BoardMinion[], mods: object, enemyMods: object = {}, e: BoardMinion[] = [bm('e', PLAIN[0]!, { attack: 0 })]): CombatResult =>
    simulate(p, e, makeRng(4), CARD_INDEX, combatSide({ tier: 6, tribes: [...TRIBES], questMods: mods }), combatSide({ tier: 6, tribes: [...TRIBES], questMods: enemyMods }));
  const gildEvents = (r: CombatResult): number => r.events.filter((ev) => ev.type === 'ascend' && ev.gild).length;
  const ENGRAVED = { keywords: ['EG'] } as unknown as Partial<BoardMinion>;

  it('Indy x Time: the right-most minion, when it is a Triple Seeker, is not Gilded and nothing comes home', () => {
    const mods = { ancientTimeGild: { label: 'Ancient of Time' } };
    const r = fight([bm('a', PLAIN[0]!), bm('s', SEEKER, ENGRAVED)], mods);
    expect(gildEvents(r)).toBe(0);
    expect(r.playerAncientGildKept ?? []).toEqual([]);
    const ok = fight([bm('s', SEEKER), bm('a', PLAIN[0]!, ENGRAVED)], mods);
    expect(gildEvents(ok)).toBe(1);
    expect(ok.playerAncientGildKept).toEqual(['a']);
    // Either side (R-SYMMETRY-01).
    expect(gildEvents(fight([bm('a', PLAIN[0]!, { attack: 0 })], {}, mods, [bm('s', SEEKER)]))).toBe(0);
  });

  it('Cindy x War: the left-most minion, when it is a Triple Seeker, is not Gilded and nothing comes home', () => {
    const mods = { ancientSocGildLeftmost: { label: 'Ancient of War' } };
    const r = fight([bm('s', SEEKER, ENGRAVED), bm('a', PLAIN[0]!)], mods);
    expect(gildEvents(r)).toBe(0);
    expect(r.playerAncientGildKept ?? []).toEqual([]);
    expect(gildEvents(fight([bm('a', PLAIN[0]!), bm('s', SEEKER)], mods))).toBe(1);
  });

  it('settle: a uid the fight hands back keeps the flag only on a card that can be Gilded (both Ancients paths)', () => {
    const board = (): BoardCard[] => [card(SEEKER, 'seek', { keywords: ['EG'] }), card(PLAIN[0]!, 'plain', { keywords: ['EG'] })];
    const indy = pickedRun('indy', 'time', { board: board() });
    // Cindy is Duos only: her run comes from the Versus dev seam, as in `ancientsCindy.test.ts`.
    let cindy = { ...createVersusRun(11, 'cindy', 'set2', { v: 1, mode: 'duos', modifiers: [] }, 'warden', { ancients: true }), phase: 'recruit', embers: 50, hand: [], board: board(), spell: null } as RunState;
    cindy = { ...cindy, ancients: { ...cindy.ancients!, points: cindy.ancients!.cost, offer: ['war', ...ANCIENT_IDS.filter((a) => a !== 'war').slice(0, 2)] } };
    cindy = reduce(cindy, { type: 'pickAncient', id: 'war' });
    expect(cindy.ancients!.picked).toBe('war');
    for (const [name, s] of [['Indy x Time', indy], ['Cindy x War', cindy]] as const) {
      const before = s.ancients!.gilds ?? 0;
      ancientAfterCombat(s, { playerDeaths: 0, playerAncientGildKept: ['seek', 'plain'] } as CombatResult);
      expect(s.board.map((c) => [c.uid, !!c.golden]), name).toEqual([['seek', false], ['plain', true]]);
      expect((s.ancients!.gilds ?? 0) - before, `${name}: one Gild counted`).toBe(1);
    }
  });
});
