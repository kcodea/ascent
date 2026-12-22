import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { CARD_INDEX, poolFor } from '@game/content';
import { combatSide, makeRng, simulate, type BoardMinion, type CombatEvent } from '@game/core';
import { replayBeats, replayOrder } from './choreo/replayOrder';
import { hoistDoomedDeaths } from './choreo/doomedDeaths';
import { dyingCollapseMs, entranceMs, entranceToken, killedByCleave, makeFrameFolder, slotSummonsOf } from './useCombatReplay';

/**
 * COMBAT SMOOTHNESS (owner + Mike 2026-12-01, recorded before/after at 60fps):
 *  - R-COMBAT-SLOT-HOLD-01: a death that ends in a summon never closes its slot (Cleave aside);
 *  - R-COMBAT-GHOST-CLOSE-01: a released slot ghost (Fel Spikes after its last volley) closes instead of vanishing;
 *  - R-COMBAT-ROW-CAP-01: a row never draws more than its 7 (bodies already at 0 die before summons land beside them);
 *  - the death / summon / Rise CSS contract.
 */
const bm = (cardId: string, attack: number, health: number, keywords: string[] = []): BoardMinion => ({ cardId, attack, health, keywords } as BoardMinion);
const fight = (p: BoardMinion[], e: BoardMinion[], seed = 7) => simulate(p, e, makeRng(seed), CARD_INDEX, combatSide({ tier: 6 }), combatSide({ tier: 6 }));

/** Every beat's frame, the way the replay folds it (same order, same beat starts, previous beat start passed). */
function frames(r: ReturnType<typeof fight>) {
  const order = replayOrder(r.events);
  const moments = replayBeats(r.events);
  const fold = makeFrameFolder();
  const names = new Map<string, string>();
  return { order, moments, frames: moments.map((m, k) => fold(r.initial, order, m.end, m.start, names, k > 0 ? moments[k - 1]!.start : undefined)) };
}

describe('R-COMBAT-SLOT-HOLD-01: a death that ends in a summon keeps its slot', () => {
  it("Mama Pup's slot is held (invisible) until its first Pup lands in it, then the Pup stands where it stood", () => {
    const r = fight([bm('nanobot', 0, 50), bm('pack', 1, 1, ['T']), bm('nanobot', 0, 50)], [bm('nanobot', 5, 60)]);
    const { order, moments, frames: fs } = frames(r);
    const packUid = r.initial.player[1]!.uid;
    const pair = slotSummonsOf(order).get(packUid);
    expect(pair, 'Mama Pup sources its first summon').toBeDefined();
    const deathBeat = moments.findIndex((m) => m.start <= pair!.death && pair!.death < m.end);
    const summonBeat = moments.findIndex((m) => m.start <= pair!.summon && pair!.summon < m.end);
    expect(summonBeat).toBeGreaterThan(deathBeat);
    // Between its death and its summon, the body is a ghost in its own slot: the row keeps three slots.
    for (let k = deathBeat + 1; k < summonBeat; k++) {
      const pack = fs[k]!.player.find((u) => u.uid === packUid);
      expect(pack?.ghost, `beat ${k}`).toBe(true);
      expect(fs[k]!.player.length).toBe(3);
    }
    // The summon beat: the ghost is gone and the Pup stands in the middle slot, in one frame.
    const at = fs[summonBeat]!.player;
    expect(at.find((u) => u.uid === packUid)).toBeUndefined();
    const summoned = order[pair!.summon] as Extract<CombatEvent, { type: 'summon' }>;
    expect(at[1]!.uid).toBe(summoned.minion.uid);
  });

  it('only the FIRST summon takes the slot over; a Cleave kill is exempt', () => {
    const ev = [
      { type: 'dmg', target: 'd', amount: 3, remainingHp: 0, source: 'c' },
      { type: 'death', target: 'd', side: 'player' },
      { type: 'summon', minion: { uid: 's1' }, side: 'player', index: 0, source: 'd' },
      { type: 'summon', minion: { uid: 's2' }, side: 'player', index: 0, source: 'd' },
    ] as unknown as CombatEvent[];
    expect(slotSummonsOf(ev).get('d')).toEqual({ death: 1, summon: 2 });
    expect(killedByCleave(ev, 1, 'd', (uid) => uid === 'c')).toBe(true);
    expect(killedByCleave(ev, 1, 'd', () => false)).toBe(false);
  });
});

describe('R-COMBAT-SLOT-HOLD-01: a Rise that cannot return keeps its slot for its first summon', () => {
  const pups = (n: number): BoardMinion[] => Array.from({ length: n }, () => bm('nanobot', 0, 50));
  /** The row's length on every beat from the Rise body's death to the end of its first summon's beat. */
  const rowAround = (cardId: string, mates: number, side: 'player' | 'enemy'): { rows: number[]; returns: boolean; summons: number; at: number; takes: boolean } => {
    const own = [...pups(Math.ceil(mates / 2)), bm(cardId, 4, 1, ['T', 'R']), ...pups(Math.floor(mates / 2))], foes = [bm('nanobot', 9, 200)];
    const r = side === 'player' ? fight(own, foes) : fight(foes, own);
    const { order, moments, frames: fs } = frames(r);
    const uid = r.initial[side].find((m) => m.cardId === cardId)!.uid;
    const d = order.findIndex((e) => e.type === 'death' && e.target === uid && !!e.rise);
    const mine = order.flatMap((e, i) => (i > d && e.type === 'summon' && e.source === uid ? [i] : []));
    const beatOf = (i: number): number => moments.findIndex((m) => m.start <= i && i < m.end);
    const last = beatOf(mine[0] ?? d + 1);
    const at = mine.length ? fs[last]![side].findIndex((u) => u.uid === (order[mine[0]!] as Extract<CombatEvent, { type: 'summon' }>).minion.uid) : -1;
    return { rows: fs.slice(beatOf(d), last + 1).map((f) => f[side].length), returns: order.some((e, i) => i > d && e.type === 'reborn' && e.target === uid), summons: mine.length, at,
      // the pair is what marks the summon as taking the slot over in place (`summoned inslot`) instead of opening one from nothing
      takes: slotSummonsOf(order).get(uid)?.death === d && slotSummonsOf(order).get(uid)?.summon === mine[0] };
  };
  for (const side of ['player', 'enemy'] as const) {
    it(`a full ${side} board: the row stays seven wide until the summon stands where the body stood`, () => {
      const x = rowAround('manasaber', 6, side);
      expect(x.returns).toBe(false);
      expect(x.summons).toBeGreaterThan(0);
      expect(x.takes).toBe(true);
      expect(new Set(x.rows)).toEqual(new Set([7]));
      expect(x.at).toBe(3);
    });
    it(`two ${side} summons fill the board: the first takes the slot`, () => {
      const x = rowAround('manasaber', 5, side);
      expect(x.returns).toBe(false);
      expect(x.summons).toBe(2);
      expect(x.takes).toBe(true);
      expect(new Set(x.rows)).toEqual(new Set([6]));
    });
  }
  it('with no summon of its own to take the place, the slot closes instead of vanishing in one frame', () => {
    const pup = bm('pup', 1, 30), foe = bm('pup', 9, 60, ['C']);
    const r = fight([pup, pup, bm('u3_noggin', 4, 1, ['T', 'R']), bm('manasaber', 4, 1, ['T']), pup, pup, pup], [foe, foe, foe, foe], 7);
    const { order, frames: fs } = frames(r);
    const uid = r.initial.player[2]!.uid;
    expect(order.some((e) => e.type === 'death' && e.target === uid && !!e.rise)).toBe(true);
    expect(order.some((e) => e.type === 'reborn' && e.target === uid)).toBe(false);
    expect(fs.filter((f) => f.player.some((u) => u.uid === uid && u.ghostLeaving)).length).toBe(1);
  });
  it('one that returns is left to its return', () => {
    const ev = (back: boolean): CombatEvent[] => [
      { type: 'death', target: 'd', side: 'player', rise: true },
      { type: 'summon', minion: { uid: 's' }, side: 'player', index: 0, source: 'd' },
      ...(back ? [{ type: 'reborn', target: 'd' }] : []),
    ] as unknown as CombatEvent[];
    expect(slotSummonsOf(ev(false)).get('d')).toEqual({ death: 0, summon: 1 });
    expect(slotSummonsOf(ev(true)).has('d')).toBe(false);
  });
});

describe('R-COMBAT-GHOST-CLOSE-01: a released ghost closes its slot', () => {
  it("Fel Spikes' held slot is kept one more beat as `ghostLeaving` after its last volley, then dropped", () => {
    const r = fight([bm('dm_felspikes', 4, 2, ['T']), bm('nanobot', 2, 30)], [bm('nanobot', 4, 30), bm('nanobot', 1, 30)]);
    const { frames: fs } = frames(r);
    const fel = r.initial.player[0]!.uid;
    const leaving = fs.findIndex((f) => f.player.some((u) => u.uid === fel && u.ghostLeaving));
    expect(leaving, 'a beat where the sprayer slot closes').toBeGreaterThan(0);
    expect(fs[leaving - 1]!.player.find((u) => u.uid === fel)?.ghost).toBe(true);
    if (leaving + 1 < fs.length) expect(fs[leaving + 1]!.player.some((u) => u.uid === fel)).toBe(false);
  });
});

describe('R-COMBAT-ROW-CAP-01: a row never draws more than 7', () => {
  it('a body already at 0 dies before a summon lands after its killing hit; a touched body stays put', () => {
    const ev = [
      { type: 'dmg', target: 'a', amount: 5, remainingHp: 0 },
      { type: 'dmg', target: 'b', amount: 5, remainingHp: 0 },
      { type: 'death', target: 'x', side: 'enemy' },
      { type: 'summon', minion: { uid: 's' }, side: 'enemy', index: 0, source: 'x' },
      { type: 'buff', target: 'b', attack: 0, health: 2 },
      { type: 'death', target: 'a', side: 'enemy' },
      { type: 'death', target: 'b', side: 'enemy' },
    ] as unknown as CombatEvent[];
    const out = hoistDoomedDeaths(ev).map((e) => (e.type === 'death' ? `death:${e.target}` : e.type));
    expect(out).toEqual(['dmg', 'dmg', 'death:x', 'death:a', 'summon', 'buff', 'death:b']);
  });

  it('random full boards (incl. the 7 to 11 repro, Outskirts seed 4) never draw more than 7 on a side', () => {
    let worst = 0;
    for (const setId of ['set2', 'set5'] as const) {
      const pool = poolFor(setId).buyable.filter((c) => (c.tier ?? 1) <= 6);
      for (let seed = 1; seed <= 40; seed++) {
        const rng = makeRng(seed * 7919 + (setId === 'set5' ? 3 : 0));
        const pick = (): BoardMinion => { const d = pool[Math.floor(rng.next() * pool.length)]!; return bm(d.id, d.attack, d.health, [...d.keywords]); };
        const r = fight(Array.from({ length: 7 }, pick), Array.from({ length: 7 }, pick), seed);
        for (const f of frames(r).frames) worst = Math.max(worst, f.player.length, f.enemy.length);
      }
    }
    expect(worst).toBeLessThanOrEqual(7);
  }, 120000);
});

describe('the pass 2 fixes (owner 2026-12-01: "fix the combat stuff")', () => {
  it("a sprayer's slot is held CONTINUOUSLY from its death to its last volley (no close and reopen on a quiet beat)", () => {
    for (const seed of [4, 62]) {
      const pool = poolFor(seed === 4 ? 'set2' : 'set5').buyable.filter((c) => (c.tier ?? 1) <= 6);
      const rng = makeRng(seed * 7919 + (seed === 62 ? 3 : 0));
      const n = 3 + Math.floor(rng.next() * 5);
      const pick = (): BoardMinion => { const d = pool[Math.floor(rng.next() * pool.length)]!; return bm(d.id, d.attack, d.health, [...d.keywords]); };
      const r = fight(Array.from({ length: 7 }, pick), Array.from({ length: n }, pick), seed);
      const fs = frames(r).frames;
      for (const side of ['player', 'enemy'] as const) {
        const seen = new Map<string, number[]>(); // ghost uid -> beats it is drawn on
        fs.forEach((f, k) => { for (const u of f[side]) if (u.ghost) (seen.get(u.uid) ?? seen.set(u.uid, []).get(u.uid)!).push(k); });
        for (const [uid, ks] of seen) expect(ks.at(-1)! - ks[0]! + 1, `${uid} held without a gap`).toBe(ks.length);
      }
    }
  });

  it('no two surviving minions ever swap places between beats (a Rise return lands where its slot was held)', () => {
    for (const setId of ['set2', 'set5'] as const) {
      const pool = poolFor(setId).buyable.filter((c) => (c.tier ?? 1) <= 6);
      for (let seed = 1; seed <= 200; seed++) {
        const rng = makeRng(seed * 7919 + (setId === 'set5' ? 3 : 0));
        const n = 3 + Math.floor(rng.next() * 5);
        const pick = (): BoardMinion => { const d = pool[Math.floor(rng.next() * pool.length)]!; return bm(d.id, d.attack, d.health, [...d.keywords]); };
        const fs = frames(fight(Array.from({ length: 7 }, pick), Array.from({ length: n }, pick), seed)).frames;
        for (let k = 1; k < fs.length; k++) for (const side of ['player', 'enemy'] as const) {
          const now = new Set(fs[k]![side].map((u) => u.uid)), before = new Set(fs[k - 1]![side].map((u) => u.uid));
          const a = fs[k - 1]![side].filter((u) => now.has(u.uid)).map((u) => u.uid).join();
          const b = fs[k]![side].filter((u) => before.has(u.uid)).map((u) => u.uid).join();
          expect(b, `${setId} seed ${seed} beat ${k} ${side}`).toBe(a);
        }
      }
    }
  }, 120000);

  it('the animation-lifetime holds mirror styles.css (R-COMBAT-ANIM-LIFETIME-01)', () => {
    expect(dyingCollapseMs('dying')).toBe(460); // --death-hold 0.14s + --death-dur 0.32s
    expect(dyingCollapseMs('dying returning')).toBe(800);
    expect(dyingCollapseMs('dying dr')).toBe(700);
    expect(dyingCollapseMs('dying dr returning')).toBe(1040);
    for (const held of ['dying rising', 'dying dr holdecho', 'dying holdslot', 'dying dr returning holdslot']) expect(dyingCollapseMs(held)).toBe(0);
    expect(entranceToken('buffed')).toBeNull();
    expect(entranceToken('summoned inslot')).toBe('summoned inslot');
    expect(entranceToken('reborn risetint-blue')).toBe('reborn risetint-blue');
    expect(entranceMs('summoned', 1)).toBe(340);
    expect(entranceMs('reborn', 2)).toBe(700); // risepop is a fixed 0.7s
    const css = readFileSync(fileURLToPath(new URL('./styles.css', import.meta.url)), 'utf8');
    expect(css).toContain('--death-hold: calc(0.14s / var(--combat-speed, 1))');
    expect(css).toContain('--death-dur: calc(0.32s / var(--combat-speed, 1))');
    expect(css).toContain('.unit.dying.dr { animation-delay: calc(0.38s / var(--combat-speed, 1)); }');
    expect(css).toContain('.unit.dying.dr.returning { animation-delay: calc(0.72s / var(--combat-speed, 1)); }');
    expect(css).toContain('.unit.dying.returning { animation-delay: calc(0.48s / var(--combat-speed, 1)); }');
    expect(css).toContain('.unit.summoned { animation: summonexpand calc(0.34s / var(--combat-speed, 1)) ease; }');
    expect(css).toContain('.unit.reborn .card { width: var(--unit-w, var(--cw)); animation: risepop 0.7s');
  });
});

describe('death / summon / Rise CSS contract', () => {
  const css = readFileSync(fileURLToPath(new URL('./styles.css', import.meta.url)), 'utf8');
  it('a slot closes from the unit\'s own width to exactly one row gap, and opens the same way', () => {
    expect(css).toMatch(/@keyframes dyingcollapse \{\s*from \{ width: var\(--unit-w, var\(--cw\)\); margin-right: 0; \}\s*to \{ width: 0; margin-right: calc\(-1 \* var\(--row-gap, 22px\)\); \}/);
    expect(css).toMatch(/@keyframes summonexpand \{\s*from \{ width: 0; margin-right: calc\(-1 \* var\(--row-gap, 22px\)\); \}/);
  });
  it('the dying card keeps the unit width and stays centred on its slot', () => {
    expect(css).toContain('.unit.dying .card { width: var(--unit-w, var(--cw)); flex: none; margin-left: calc((100% - var(--unit-w, var(--cw))) / 2);');
  });
  it('a Rise return does not regrow its held slot; a held slot and its summon never close or open', () => {
    expect(css).toMatch(/\.unit\.reborn \{ z-index: 14; \}/);
    expect(css).toContain('.unit.dying.holdslot { animation: none; }');
    expect(css).toContain('.unit.summoned.inslot { animation: none; }');
    expect(css).toContain('.unit.ghostleave { animation: dyingcollapse');
  });
});
