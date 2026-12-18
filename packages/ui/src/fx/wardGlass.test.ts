/** R-MIRROR-TENDRIL-FX-01 (owner 2026-12-17: "m6 long is perfect"). */
import { describe, expect, it } from 'vitest';
import { CARD_INDEX, SETS } from '@game/content';
import { combatSide, makeRng, simulate, type BoardMinion, type CombatEvent, type QuestCombatMods } from '@game/core';
import bindings from '../choreo/bindings.json';
import { isWardPulse, planWardFlights, wardBurst, wardFlightHold, wardFlightPower, type WardFlight } from '../choreo/channels/wardFlights';
import { runeOfHit } from '../choreo/channels/runeHits';
import type { Moment } from '../choreo/compile';
import { replayBeats, replayOrder } from '../choreo/replayOrder';
import { boundRuneVolleys, computeFrame, runeSpikeLead } from '../useCombatReplay';
import tendrilDef from './defs/ward-tendril.json';
import { layerNaturalSpanMs } from './playLifetime';
import { shoveFrames } from './primitives/wardGlass';
import './primitives';
import { HOT_BURST_MS, HOT_RUNE_MS, WARD_BURST_MS, wardEndMs, wardHitMs } from './wardClock';
import { BADGES, FLOATS_PER_VERTEX, GLASS, GlassBuffer, MAX_QUADS, PIECES, runePose, shoveAt, writeWardTendril } from './wardGlassDraw';
import type { WardShot } from './wardShots';

const up: WardShot = {
  sx: 960, sy: 700, offX: 0, offY: 0, slipX: 0, slipY: 0, tx: 1200, ty: 380, qx: 560, qy: 900, rune: 60,
  card: 150, power: 1, burst: WARD_BURST_MS, lead: true, part: 0, parts: 1, shared: false, seed: 0,
};
const down: WardShot = { ...up, sy: 380, ty: 700, qy: 90 };
const HIT = wardHitMs(WARD_BURST_MS);

/** The centre of every quad of the shell's glass at `t`. */
function glass(t: number, shot: WardShot): Array<[number, number]> {
  const q = new GlassBuffer();
  writeWardTendril(q, 'over', t, shot);
  const out: Array<[number, number]> = [];
  for (let i = 0; i < q.quads; i++) {
    const o = (i * 4 + 1) * FLOATS_PER_VERTEX;
    if (q.data[o + 4] === GLASS) out.push([q.data[o]!, q.data[o + 1]!]);
  }
  return out;
}

describe('the look', () => {
  it('is the whole Ward: the pieces cover the shell and leave no hole', () => {
    expect(PIECES.length).toBeGreaterThan(16);
    expect(PIECES.filter((p) => p.firm)).toHaveLength(3);
    const area = PIECES.reduce((n, p) => n + p.area, 0);
    expect(area / (Math.PI * 90 * 118)).toBeGreaterThan(0.95);
  });

  it('keeps the approved timing: the rune bursts at 540 ms, the hit lands at 770', () => {
    expect([WARD_BURST_MS, HIT]).toEqual([540, 770]);
    expect(tendrilDef.duration).toBe(wardEndMs(WARD_BURST_MS));
    expect(layerNaturalSpanMs({ primitive: 'wardGlass', params: {}, at: 0 } as never)).toBe(wardEndMs(WARD_BURST_MS));
  });

  it('the glass waits on its own minion until the tendril comes, then ends on the enemy, for either side', () => {
    for (const shot of [up, down]) {
      for (const t of [0, 200, WARD_BURST_MS]) for (const [x, y] of glass(t, shot)) expect(Math.hypot(x - shot.sx, y - shot.sy)).toBeLessThan(150);
      for (const [x, y] of glass(HIT, shot)) expect(Math.hypot(x - shot.tx, y - shot.ty)).toBeLessThan(200);
      expect(glass(wardEndMs(WARD_BURST_MS) - 1, shot)).toHaveLength(0);
    }
  });

  it('while the rune charges, the glass leaves the minion\'s Attack and Health readable', () => {
    const k = up.card / 190;
    for (let t = 230; t < WARD_BURST_MS; t += 20) {
      for (const [bx, by] of BADGES) for (const [x, y] of glass(t, up)) expect(Math.hypot(x - up.sx - bx * k, y - up.sy - by * k)).toBeGreaterThan(12);
    }
  });

  it('a minion that broke its Ward mid-swing keeps the glass round it on the way home, and a row that closed up still gets hit', () => {
    const away: WardShot = { ...up, offX: 200, offY: -250 };
    const mean = (pts: Array<[number, number]>): [number, number] => [pts.reduce((n, p) => n + p[0], 0) / pts.length, pts.reduce((n, p) => n + p[1], 0) / pts.length];
    const [x0, y0] = mean(glass(0, away));
    expect(Math.hypot(x0 - 1160, y0 - 450)).toBeLessThan(25);
    const [x1, y1] = mean(glass(400, away));
    expect(Math.hypot(x1 - 960, y1 - 700)).toBeLessThan(25);
    const [x2] = mean(glass(WARD_BURST_MS, { ...up, sx: 900, slipX: 60 }));
    expect(Math.abs(x2 - 960)).toBeLessThan(25);
  });

  it('never overflows its buffer, hot or cold, and clears what the last frame drew', () => {
    const q = new GlassBuffer();
    let most = 0;
    for (const burst of [WARD_BURST_MS, HOT_BURST_MS, 300]) {
      for (let t = 0; t <= wardEndMs(burst); t += 4) {
        writeWardTendril(q, 'over', t, { ...up, power: 1.22, burst });
        most = Math.max(most, q.quads);
        for (let i = 0; i < q.quads * 4 * FLOATS_PER_VERTEX; i++) if (!Number.isFinite(q.data[i]!)) throw new Error(`${burst} ${t}`);
      }
    }
    expect(most).toBeLessThan(MAX_QUADS);
    writeWardTendril(q, 'over', HIT + 30, up); q.finish();
    const shown = q.quads;
    writeWardTendril(q, 'over', wardEndMs(WARD_BURST_MS), up); q.finish();
    expect(q.quads).toBe(0);
    expect(q.data.subarray(0, shown * 4 * FLOATS_PER_VERTEX).every((x) => x === 0)).toBe(true);
  });

  it('two copies of the rune deal one Ward\'s glass out between two enemies', () => {
    const whole = glass(300, up).length;
    expect(glass(300, { ...up, parts: 2 }).length + glass(300, { ...up, part: 1, parts: 2 }).length).toBe(whole);
    expect(glass(300, { ...up, parts: 0 })).toHaveLength(0);
  });

  it('the rune swells as it fills and kicks as the tendril leaves; the struck card is pushed along the shot and ends at rest', () => {
    expect(runePose(0, WARD_BURST_MS).scale).toBe(1);
    expect(runePose(490, WARD_BURST_MS).scale).toBeGreaterThan(1.1);
    expect(runePose(WARD_BURST_MS, WARD_BURST_MS).scale).toBeGreaterThan(1.2);
    expect(shoveAt(0, 0, -1, 1).y).toBeLessThan(-20);
    expect(shoveAt(0, 0, -1, 1).y).toBeCloseTo(-shoveAt(0, 0, 1, 1).y, 6);
    expect(shoveFrames(0, -1, 150, 1).at(-1)!.transform).toBe('translate(0.00px, 0.00px) rotate(0.00deg)');
    expect([1, 3, 24, 900].map((n) => +wardFlightPower(n).toFixed(2))).toEqual([0.9, 0.9, 1.22, 1.22]);
  });
});

const PLAIN = Object.values(CARD_INDEX).filter((c) => !c.spell && !c.token && !c.universalTribe && c.tribe === 'neutral' && !c.tribe2 && c.effects.length === 0 && c.keywords.length === 0)
  .map((c) => c.id).filter((id) => !['sylus', 'chronos', 'yazzus', 'drummer', 'uron', 'zyff'].includes(id));
const m = (uid: string, attack: number, health: number, keywords: string[] = [], cardId = PLAIN[1]!): BoardMinion =>
  ({ sourceUid: uid, cardId, attack, health, keywords, golden: false }) as BoardMinion;
interface Fight { raw: CombatEvent[]; initial: ReturnType<typeof simulate>['initial']; events: CombatEvent[]; beats: Moment[]; flights: WardFlight[]; player: string[]; enemy: string[] }
function fight(p: BoardMinion[], e: BoardMinion[], pm: QuestCombatMods, em: QuestCombatMods = {}, seed = 4): Fight {
  const side = (questMods: QuestCombatMods) => combatSide({ tier: 6, tribes: [...SETS.set2.tribes], questMods });
  const r = simulate(p, e, makeRng(seed), CARD_INDEX, side(pm), side(em));
  const events = replayOrder(r.events) as CombatEvent[];
  const beats = replayBeats(r.events);
  return { raw: r.events, initial: r.initial, events, beats, flights: planWardFlights(beats, events), player: r.initial.player.map((x) => x.uid), enemy: r.initial.enemy.map((x) => x.uid) };
}
/** Who is left, with what stats and Ward, once every event has been folded. */
const ending = (initial: Fight['initial'], events: CombatEvent[]): string[] => {
  const end = computeFrame(initial, events, events.length, events.length, new Map());
  return [...end.player, ...end.enemy].filter((u) => u.health > 0).map((u) => `${u.uid} ${u.attack}/${u.health} ${[...u.keywords].sort().join(',')}`);
};
const SHEEN: QuestCombatMods = { runeMirrorSheen: true };

describe('when it plays', () => {
  it('only Mirror Sheen throws it, and no fel spike flies with it', () => {
    const rows = (bindings as { cards: Record<string, { damage?: { def: string } }> }).cards;
    expect(Object.keys(rows).filter((id) => rows[id]!.damage?.def === 'ward-tendril')).toEqual(['rune_mirror_sheen']);
    const f = fight([m('s', 4, 900, ['DS'])], [m('a', 3, 900), m('b', 1, 900)], SHEEN);
    for (const b of f.beats) { expect(boundRuneVolleys(b, f.events)).toEqual([]); expect(runeSpikeLead(b, f.events)).toBe(0); }
  });

  it('it starts on the beat the Ward breaks, and the hit is due as it lands', () => {
    const f = fight([m('s', 4, 900, ['DS'])], [m('a', 3, 900), m('b', 1, 900)], SHEEN);
    const w = f.flights[0]!;
    expect(w).toMatchObject({ from: f.player[0], side: 'player', amount: 4, part: 0, parts: 1 });
    expect(f.events[w.breakIdx]).toMatchObject({ type: 'shield', target: f.player[0] });
    expect(w.launchBeat).toBeLessThan(w.hitBeat);
    const pulse = f.beats[w.launchBeat + 1]!;
    expect(isWardPulse(pulse, f.events)).toBe(true);
    expect(wardFlightHold(f.flights, w.launchBeat + 1, true, 700, () => HIT)).toBe(1);
    expect(wardFlightHold(f.flights, w.hitBeat, false, 50, () => 754)).toBe(754);
    expect(wardFlightHold(f.flights, w.hitBeat, false, 50, () => -3)).toBe(1);
    expect(wardFlightHold(f.flights, w.hitBeat, false, 50, () => null)).toBeNull();
  });

  it('what plays between the break and the hit plays inside the charge', () => {
    const f = fight([m('a', 3, 900)], [m('x', 1, 900, ['DS']), m('y', 1, 900)], {}, { ...SHEEN, runeBastion: true, runeShatterproof: true });
    const w = f.flights[0]!;
    expect(w.side).toBe('enemy');
    expect(w.hitBeat).toBeGreaterThan(w.launchBeat + 1);
    expect(wardFlightHold([w], w.launchBeat + 1, false, 900, () => 600)).toBe(600);
    expect(wardFlightHold([w], w.launchBeat + 1, false, 200, () => 600)).toBe(200);
  });

  it('the first Ward charges in full, one that breaks during the charge joins it, and a hot rune skips it', () => {
    expect(wardBurst(null)).toEqual({ burst: WARD_BURST_MS, lead: true });
    expect(wardBurst(300)).toEqual({ burst: 300, lead: false });
    expect(wardBurst(-200)).toEqual({ burst: HOT_BURST_MS, lead: true });
    expect(wardHitMs(wardBurst(-200).burst)).toBe(320);
    expect(wardBurst(-HOT_RUNE_MS - 1)).toEqual({ burst: WARD_BURST_MS, lead: true });
    for (const t of [80, 0, -200]) expect(wardBurst(t, 0), 'HOT_RUNE_MS = 0 turns the hot rune off').toEqual({ burst: WARD_BURST_MS, lead: true });
  });

  it('an enemy Ward that takes the hit throws its own glass from that moment', () => {
    const f = fight([m('s', 1, 900, ['DS'])], [m('a', 3, 900, ['DS'])], SHEEN, SHEEN);
    const [one, two] = f.flights;
    expect(one!.target).toBe(two!.from);
    expect(two!.side).not.toBe(one!.side);
    expect(two!.launchBeat).toBe(one!.hitBeat);
  });

  it('Wards broken by one blow break together and land together: a Cleave and a spray', () => {
    const wards = [m('x', 3, 900, ['DS']), m('y', 2, 900, ['DS']), m('z', 1, 900, ['DS'])];
    const cleave = fight([m('c', 4, 900, ['C']), m('q', 1, 900), m('r', 1, 900), m('t', 1, 900)], wards, {}, SHEEN);
    const spray = fight([m('f', 4, 1, [], 'dm_felspikes'), m('q', 1, 900)], wards, {}, SHEEN);
    for (const f of [cleave, spray]) {
      const groups = new Map<number, WardFlight[]>();
      for (const w of f.flights) groups.set(w.launchBeat, [...(groups.get(w.launchBeat) ?? []), w]);
      const most = [...groups.values()].sort((a, b) => b.length - a.length)[0]!;
      expect(most.length).toBeGreaterThan(1);
      expect(new Set(most.map((w) => w.hitBeat)).size).toBe(1);
      expect(most[0]!.hitBeat).toBeGreaterThan(most[0]!.launchBeat);
    }
  });

  it('a Resilient Ward that only cracks throws nothing', () => {
    const f = fight([m('a', 3, 900)], [m('x', 1, 900, ['DS', 'RW'])], {}, SHEEN);
    const crack = f.events.findIndex((e) => e.type === 'wardDowngrade');
    const broke = f.events.findIndex((e) => e.type === 'shield');
    expect(crack).toBeGreaterThanOrEqual(0);
    expect(broke).toBeGreaterThan(crack);
    expect(f.flights.every((w) => w.id > broke)).toBe(true);
  });

  it('a fight without the rune plans nothing', () => {
    expect(fight([m('s', 4, 60, ['DS'])], [m('a', 3, 60)], {}).flights).toEqual([]);
  });

  it('over many fights: every hit has one tendril that starts before it, and the board ends exactly as the log says', () => {
    const kw = [['DS'], ['DS', 'C'], ['DS', 'RW'], ['DS', 'V'], ['C'], []];
    const mods: QuestCombatMods[] = [SHEEN, {}, { ...SHEEN, runeBastion: true }, { ...SHEEN, runeShatterproof: true }];
    let hits = 0;
    for (let seed = 1; seed <= 160; seed++) {
      const rng = makeRng(seed);
      const row = (s: string): BoardMinion[] => Array.from({ length: 3 + rng.int(5) }, (_, i) =>
        m(`${s}${i}`, 1 + rng.int(9), 3 + rng.int(30), kw[rng.int(kw.length)], rng.int(6) === 0 ? 'dm_felspikes' : undefined));
      const f = fight(row('p'), row('e'), SHEEN, mods[rng.int(mods.length)]!, seed);
      f.events.forEach((e, i) => {
        if (runeOfHit(e) !== 'rune_mirror_sheen') return;
        hits++;
        const b = f.beats.findIndex((x) => i >= x.start && i < x.end);
        const mine = f.flights.filter((w) => w.hitBeat === b && w.target === (e as { target: string }).target);
        expect(mine.length, `seed ${seed} event ${i}`).toBeGreaterThan(0);
        for (const w of mine) expect(w.launchBeat, `seed ${seed} event ${i}`).toBeLessThan(b);
      });
      expect(f.events.filter((e) => e.type === 'dmg').length).toBe(f.raw.filter((e) => e.type === 'dmg').length);
      expect(ending(f.initial, f.events), `seed ${seed}`).toEqual(ending(f.initial, f.raw));
    }
    expect(hits).toBeGreaterThan(300);
  });
});
