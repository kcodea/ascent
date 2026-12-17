/** R-FEL-SKEWER-01 (owner 2026-12-17: "i like skewer, branch off and build that too"). */
import { describe, expect, it } from 'vitest';
import bindings from '../choreo/bindings.json';
import skewerDef from './defs/fel-skewer.json';
import { knockFrames } from './primitives/knock';
import { CRYSTAL, FLOATS_PER_VERTEX, MAX_QUADS, QuadBuffer, SKEWER_END_MS, SKEWER_HOLD_MS, SKEWER_IMPACT_MS, knockAt, writeSkewer, type SkewerShot } from './skewerDraw';
import { combatSide, makeRng, simulate, type BoardMinion, type CombatEvent } from '@game/core';
import { CARD_INDEX } from '@game/content';
import { replayBeats, replayOrder } from '../choreo/replayOrder';
import { refreshDefs } from './fxDefs';
import { echoDeliveryLead, runeLaunchDelayMs, volleyScale, volleySpeed } from '../useCombatReplay';
import './primitives';

const MID = 540;
const up: SkewerShot = { sx: 960, sy: 700, tx: 960, ty: 380, card: 150, bulk: 1 };
const down: SkewerShot = { sx: 960, sy: 380, tx: 960, ty: 700, card: 150, bulk: 1 };

/** Every vertex of one kind drawn at `t`. */
function points(half: 'over' | 'under', t: number, shot: SkewerShot, kind = CRYSTAL): Array<[number, number]> {
  const q = new QuadBuffer();
  writeSkewer(q, half, t, shot, MID);
  const out: Array<[number, number]> = [];
  for (let v = 0; v < q.quads * 4; v++) {
    const o = v * FLOATS_PER_VERTEX;
    if (q.data[o + 4] === kind) out.push([q.data[o]!, q.data[o + 1]!]);
  }
  return out;
}

describe('the fel skewer', () => {
  it('Fel Spikes and the five runes throw it; Backdraft does not', () => {
    const rows = (bindings as { cards: Record<string, { damage?: { def: string } }> }).cards;
    const users = Object.keys(rows).filter((id) => rows[id]!.damage?.def === 'fel-skewer').sort();
    expect(users).toEqual(['dm_felspikes', 'rune_hellfire', 'rune_imp_legion', 'rune_mirror_sheen', 'rune_pitchforks', 'rune_wildfire']);
  });

  it('the damage is held to the moment the crystal connects', () => {
    const at = skewerDef.layers.filter((l) => l.anchor === 'target').map((l) => l.at);
    expect(Math.max(...at)).toBe(SKEWER_IMPACT_MS);
    expect(skewerDef.duration).toBe(SKEWER_END_MS);
  });

  it('goes clean through: the tip is past the far edge of the card, behind it, while it is pinned', () => {
    for (const shot of [up, down]) {
      const dir = Math.sign(shot.ty - shot.sy);
      const tip = points('under', SKEWER_IMPACT_MS + 60, shot).map(([, y]) => (y - shot.ty) * dir);
      const shaft = points('over', SKEWER_IMPACT_MS + 60, shot).map(([, y]) => (y - shot.ty) * dir);
      expect(Math.max(...tip)).toBeGreaterThan(93 + 40); // the card's oval ends at 93 px
      expect(Math.min(...shaft)).toBeLessThan(-93); // and the shaft still stands out of the near side
    }
  });

  it('nothing reaches the card before the hit, and nothing is left at the end', () => {
    expect(points('under', SKEWER_IMPACT_MS - 60, up)).toEqual([]);
    const q = new QuadBuffer();
    for (const half of ['over', 'under'] as const) { writeSkewer(q, half, SKEWER_END_MS, up, MID); expect(q.quads).toBe(0); }
  });

  it('a shot by either side is the same picture turned over', () => {
    for (const t of [40, 160, 229]) {
      const a = points('over', t, up);
      const b = points('over', t, down);
      expect(b.length).toBe(a.length);
      const reach = (p: Array<[number, number]>, s: SkewerShot): number => Math.max(...p.map(([, y]) => (y - s.sy) * Math.sign(s.ty - s.sy)));
      expect(reach(b, down)).toBeCloseTo(reach(a, up), 2);
    }
    const u = knockAt(80, 0, -1);
    const d = knockAt(80, 0, 1);
    expect(u.y).toBeCloseTo(-d.y, 6);
  });

  it('a thrower that already left the board still skewers the card, outward on both sides', () => {
    for (const ty of [300, 800]) {
      const tip = points('under', SKEWER_IMPACT_MS + 60, { sx: 960, sy: ty, tx: 960, ty, card: 150, bulk: 1 });
      expect(tip.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y))).toBe(true);
      expect(tip.some(([, y]) => (ty < MID ? y < ty - 100 : y > ty + 100))).toBe(true);
    }
  });

  it('never overflows its buffer, and clears what the last frame drew', () => {
    const q = new QuadBuffer();
    let most = 0;
    for (let t = 0; t <= SKEWER_END_MS; t += 4) for (const half of ['over', 'under'] as const) {
      writeSkewer(q, half, t, up, MID);
      most = Math.max(most, q.quads);
    }
    expect(most).toBeLessThan(MAX_QUADS);
    writeSkewer(q, 'over', SKEWER_IMPACT_MS + SKEWER_HOLD_MS + 20, up, MID); q.finish();
    const shown = q.quads;
    writeSkewer(q, 'over', 20, up, MID); q.finish();
    expect(q.data.subarray(q.quads * 4 * FLOATS_PER_VERTEX, shown * 4 * FLOATS_PER_VERTEX).every((x) => x === 0)).toBe(true);
  });

  it('the struck card is shoved along the shot, and every card motion starts and ends at rest', () => {
    const rest = 'translate(0.00px, 0.00px) rotate(0.00deg)';
    for (const kind of ['hit', 'recoil'] as const) {
      const f = knockFrames(kind, 0, -1, 0.8);
      expect(f[0]!.transform).toBe(rest);
      expect(f.at(-1)!.transform!.toString().replace(/-0\.00/g, '0.00')).toBe(rest);
    }
    expect(knockAt(100, 0, -1).y).toBeLessThan(-20);
  });

  it('the number lands with the hit, also when the thrower died on its own swing', () => {
    refreshDefs();
    const bm = (cardId: string, attack: number, health: number): BoardMinion => ({ cardId, attack, health, keywords: [] });
    const r = simulate([bm('dm_felspikes', 1, 1), bm('trainingdummy', 0, 900)], [bm('trainingdummy', 3, 900)], makeRng(3), CARD_INDEX, combatSide({ tier: 6 }), combatSide({ tier: 6 }));
    const events = replayOrder(r.events) as CombatEvent[];
    const moments = replayBeats(r.events);
    const ids = new Map([...r.initial.player, ...r.initial.enemy].map((m) => [m.uid, m.cardId] as const));
    const src = r.initial.player[0]!.uid;
    const k = moments.findIndex((m) => events.slice(m.start, m.end).some((e) => e.type === 'dmg' && e.wave !== undefined && e.source === src));
    const dead = moments.slice(0, k).reverse().find((m) => events.slice(m.start, m.end).some((e) => e.type === 'death' && e.target === src))!;
    expect(echoDeliveryLead(dead, moments[k]!, events, ids)).toBe(400 + SKEWER_IMPACT_MS);
    // Killed on its own swing: it is pulled home (340 ms) before its Echo launches.
    expect(echoDeliveryLead(dead, moments[k]!, events, ids, src)).toBe(340 + 400 + SKEWER_IMPACT_MS);
    // A Hellfire swing holds for its 540 ms wind-up: the crystal leaves late enough to connect as it ends.
    expect(runeLaunchDelayMs('fel-skewer', 540) + SKEWER_IMPACT_MS).toBe(540);
    expect(runeLaunchDelayMs('fel-skewer', 0)).toBe(120);
    // The wait is divided by the combat speed, so the crystal plays at that speed too.
    expect(volleySpeed('fel-skewer', 3)).toBe(3);
    expect(volleySpeed('fel-spike', 3)).toBe(1);
  });

  it('a volley of more than two throws smaller crystals; other volleys keep their size', () => {
    expect([1, 2, 3, 7].map((n) => volleyScale('fel-skewer', n))).toEqual([1, 1, 0.72, 0.72]);
    expect(volleyScale('fel-spike', 7)).toBe(1);
  });
});
