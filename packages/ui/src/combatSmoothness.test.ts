import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { CARD_INDEX, poolFor } from '@game/content';
import { combatSide, makeRng, simulate, type BoardMinion, type CombatEvent } from '@game/core';
import { replayBeats, replayOrder } from './choreo/replayOrder';
import { hoistDoomedDeaths } from './choreo/doomedDeaths';
import { killedByCleave, makeFrameFolder, slotSummonsOf } from './useCombatReplay';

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
