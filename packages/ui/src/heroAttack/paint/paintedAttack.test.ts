// @vitest-environment jsdom
/**
 * THE PAINTED ATTACKS (owner picks, 2026-12-30): Banana Cannon "Full Auto, Jammed In", Grave Call "Soul Rip", Venom Volley "Bad
 * Blood" (no bell), Top Rope "Slingshot". Covered: what each damage tier adds, every frame of every tier drawable from both sides
 * and on any screen shape, a foe's attack the exact mirror of yours, the blow landing once on its beat, both portraits home at the
 * end and put back on every way out, and the sounds.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { Container } from 'pixi.js';
import { formationOf } from '../formationFixtures';
import { BANANA, playHeroBanana } from '../../heroBanana/heroBanana';
import { UNDEAD, playHeroUndead } from '../../heroUndead/heroUndead';
import { POISON, playHeroPoison } from '../../heroPoison/heroPoison';
import { WRESTLE, playHeroWrestle } from '../../heroWrestle/heroWrestle';
import { tierBase } from './paintConfig';
import { PaintList, MAX_BLOBS, type PaintCommand } from './paintList';
import { worldOf, type World } from './paintPieces';
import { poseMatrix, type PaintedAttackDef, type PaintedAttackHandle, type PaintedAttackOptions, type PaintSound } from './paintedAttack';

type AnyDef = PaintedAttackDef<{ hit: number }>;
type Player = (o: PaintedAttackOptions) => PaintedAttackHandle;
const ATTACKS: [string, AnyDef, Player][] = [
  ['banana', BANANA as unknown as AnyDef, playHeroBanana], ['undead', UNDEAD as unknown as AnyDef, playHeroUndead],
  ['poison', POISON as unknown as AnyDef, playHeroPoison], ['wrestle', WRESTLE as unknown as AnyDef, playHeroWrestle],
];
const DAMAGE = [3, 8, 15, 24] as const;
const tierOf = (def: AnyDef, i: number): AnyDef['tiers'][number] & ReturnType<typeof tierBase> => ({ ...def.tiers[i]!, ...tierBase((i + 1) as 1 | 2 | 3 | 4) });
const seat = (x: number, y: number): World['A'] => ({ x, y, r: 118, art: 110 });
/** Your strike on a full screen, the foe's (the same seats swapped), an ultrawide one, and the Collection's small box. */
const WORLDS: [string, World][] = [
  ['you', worldOf(seat(142, 704), seat(1478, 138), 1600, 900)], ['foe', worldOf(seat(1478, 138), seat(142, 704), 1600, 900)],
  ['ultrawide', worldOf(seat(142, 704), seat(1990, 138), 2132, 900)], ['sandbox', worldOf(seat(180, 330), seat(940, 330), 1120, 657)],
];

afterEach(() => { document.body.innerHTML = ''; document.body.className = ''; });

describe('what each damage tier adds', () => {
  it('Banana Cannon: more shots, then one, two, three, four slams, and the last slam is the blow', () => {
    expect(BANANA.tiers.map((q) => q.slams.length)).toEqual([1, 2, 3, 4]);
    expect(BANANA.tiers.map((q) => q.shots.length)).toEqual([0, 2, 5, 10]);
    for (const q of BANANA.tiers) {
      expect(q.slams.at(-1)).toBe(q.hit);
      expect(q.stick).toBeGreaterThan(q.giant);
      expect(q.slams[0]).toBeGreaterThan(q.stick);
    }
  });
  it('Banana Cannon: the cannon is drawn over the hero portrait on every frame it shows, from both sides', () => {
    for (const [, d] of WORLDS) for (let i = 0; i < 4; i++) {
      const q = tierOf(BANANA as unknown as AnyDef, i), e = new PaintList();
      let seen = 0;
      for (let t = 0; t < q.hit; t += 50) {
        e.begin();
        (BANANA as unknown as AnyDef).draw(e, t, d, q);
        const im = e.commands.map((c, n) => ({ c, n })).filter((x) => x.c.k === 'im') as { c: Extract<PaintCommand, { k: 'im' }>; n: number }[];
        const gun = im.filter((x) => x.c.id === 'cannon' || x.c.id === 'cannonFired');
        if (!gun.length) continue;
        seen++;
        // Two portraits are cut out per frame: the foe's first, then the striking hero's.
        const holes = im.filter((x) => x.c.mode === 'cut');
        expect(holes).toHaveLength(2);
        expect(Math.min(...gun.map((x) => x.n))).toBeGreaterThan(holes[1]!.n);
      }
      expect(seen).toBeGreaterThan(5);
    }
  });
  it('Soul Rip drags the soul further with more tendrils; Bad Blood beats more; Slingshot throws further', () => {
    expect(UNDEAD.tiers.map((q) => q.drag)).toEqual([0.17, 0.28, 0.39, 0.5]);
    expect(UNDEAD.tiers.map((q) => q.tendrils)).toEqual([2, 3, 5, 7]);
    expect(POISON.tiers.map((q) => q.beats.length)).toEqual([0, 1, 2, 2]);
    expect(WRESTLE.tiers.map((q) => q.far)).toEqual([0.34, 0.55, 0.8, 1]);
  });
});

const numbers = (c: PaintCommand): number[] => (c.k === 'im' ? [c.x, c.y, ...c.m, c.al, c.flash] : c.k === 'pour' ? [c.from, c.count, ...c.box] : [c.from, c.count]);

describe('every frame of every tier can be drawn, from both sides and on any screen shape', () => {
  for (const [style, def] of ATTACKS) for (const [where, d] of WORLDS) {
    it(`${style}, ${where}`, () => {
      const e = new PaintList();
      for (let i = 0; i < 4; i++) {
        const q = tierOf(def, i);
        for (let t = -40; t <= q.hit + def.after; t += 25) {
          e.begin();
          def.draw(e, t, d, q);
          expect(e.commands.every((c) => numbers(c).every(Number.isFinite)), `tier ${i + 1} at ${t}`).toBe(true);
          expect(e.verts.subarray(0, e.nVerts * 12).every(Number.isFinite)).toBe(true);
          expect(e.nBlobs).toBeLessThan(MAX_BLOBS);
          expect(e.poses.me && e.poses.foe, `both portraits placed at ${t}`).toBeTruthy();
        }
        // It ends with both portraits in their seats, upright, and nothing left on the table.
        const { me, foe } = e.poses;
        for (const [p, s] of [[me!, d.A], [foe!, d.B]] as const) {
          expect(Math.hypot(p.x - s.x, p.y - s.y), `${style} tier ${i + 1} home`).toBeLessThan(1);
          expect(p.s).toBeCloseTo(1, 2);
          expect(Math.abs(Math.sin(p.rot / 2))).toBeLessThan(0.01);
          expect(Math.abs(p.sq)).toBeLessThan(0.01);
        }
      }
    });
  }

  it("a foe's attack is the exact mirror of yours: both portraits take the same paths, turned round", () => {
    const you = WORLDS[0]![1], foe = worldOf(seat(1600 - 142, 900 - 704), seat(1600 - 1478, 900 - 138), 1600, 900);
    const a = new PaintList(), b = new PaintList();
    for (const [style, def] of ATTACKS) {
      const q = tierOf(def, 3);
      let worst = 0;
      for (let t = 0; t <= q.hit + def.after; t += 40) {
        a.begin(); b.begin(); def.draw(a, t, you, q); def.draw(b, t, foe, q);
        for (const who of ['me', 'foe'] as const) worst = Math.max(worst, Math.abs(a.poses[who]!.x + b.poses[who]!.x - 1600));
      }
      // Heights rise up the screen for both, and a tremble is not mirrored, so this is close, not exact.
      expect(worst, style).toBeLessThan(16);
    }
  });

  it('Slingshot: the clothesline meets the struck hero, and its number lands there', () => {
    for (const [, d] of WORLDS) for (let i = 0; i < 4; i++) {
      const q = { ...WRESTLE.tiers[i]!, ...tierBase((i + 1) as 1 | 2 | 3 | 4) }, at = WRESTLE.blowAt!(d, q), e = new PaintList();
      e.begin(); WRESTLE.draw(e, q.hit, d, q);
      expect(Math.hypot(e.poses.foe!.x - at.x, e.poses.foe!.y - at.y)).toBeLessThan(5);
      expect(Math.hypot(e.poses.me!.x - at.x, e.poses.me!.y - at.y), 'the striker is touching them').toBeLessThan(d.A.r + d.B.r);
      expect(at.x > 60 && at.x < d.W - 60 && at.y > 60 && at.y < d.H - 60).toBe(true);
    }
  });
});

function play(player: Player, total: number, side: 'player' | 'opp', more: Partial<PaintedAttackOptions> = {}) {
  const fns: ((dt: number) => void)[] = [], root = new Container(), stage = document.createElement('div');
  const attackerEl = document.createElement('div'), defenderEl = document.createElement('div');
  stage.append(attackerEl, defenderEl); document.body.append(stage);
  const near = { x: 171, y: 845 }, far = { x: 1773, y: 165 };
  const impacts: number[] = [];
  let ended = 0;
  const h: PaintedAttackHandle = player({
    formation: formationOf([1, total - 1], total), total, side, attacker: side === 'player' ? near : far, defender: side === 'player' ? far : near,
    attackerRadius: 133, defenderRadius: 130, reduced: false, sound: false, safety: false, host: stage, camera: stage, attackerEl, defenderEl,
    frames: (f) => { fns.push(f); return () => { fns.splice(fns.indexOf(f), 1); }; }, mount: (c) => { root.addChild(c); return () => root.removeChild(c); },
    onImpact: () => { impacts.push(h.elapsed()); }, onDone: () => { ended++; }, ...more,
  });
  const tick = (ms: number): void => { for (let t = 0; t < ms; t += 16) [...fns].forEach((f) => f(16)); };
  const clean = (): boolean => !fns.length && !root.children.length && !stage.style.transform && !attackerEl.style.transform && !defenderEl.style.transform && !/duel-/.test(document.body.className);
  return { h, tick, impacts, attackerEl, defenderEl, clean, ended: () => ended };
}

describe('played through', () => {
  for (const [style, , player] of ATTACKS) {
    it(`${style}: the blow lands once on its beat at every tier, and everything is put back`, () => {
      for (const side of ['player', 'opp'] as const) DAMAGE.forEach((total, i) => {
        const r = play(player, total, side);
        expect(r.h.plan.tier).toBe(i + 1);
        r.tick(r.h.plan.impactAt - 40);
        expect(r.impacts).toEqual([]);
        expect(r.attackerEl.style.transform || r.defenderEl.style.transform, 'a portrait is moving').not.toBe('');
        r.tick(80);
        expect(r.impacts).toHaveLength(1);
        r.tick(r.h.plan.endAt);
        expect(r.h.done && r.ended() === 1 && r.impacts.length === 1).toBe(true);
        expect(r.clean()).toBe(true);
      });
    });

    it(`${style}: stopped early, at any moment, it still puts everything back`, () => {
      for (const at of [200, 900, 1700, 2600, 3600]) {
        const a = play(player, 24, 'player'); a.tick(at); a.h.finish();
        expect(a.impacts).toHaveLength(1);
        expect(a.clean()).toBe(true);
        const b = play(player, 24, 'opp'); b.tick(at); b.h.cancel();
        expect(b.clean()).toBe(true);
      }
    });

    it(`${style}: reduced motion draws and moves nothing, and still lands the blow`, () => {
      const r = play(player, 24, 'player', { reduced: true });
      expect(r.h.scene).toBeNull();
      for (let i = 0; i < 200 && !r.h.done; i++) { r.tick(32); expect(r.attackerEl.style.transform + r.defenderEl.style.transform).toBe(''); }
      expect(r.impacts).toHaveLength(1);
      expect(r.h.done).toBe(true);
    });
  }

  it('Top Rope lifts both portraits over the board (the struck one crosses it); the others lift only the striker', () => {
    for (const [style, , player] of ATTACKS) {
      const r = play(player, 24, 'opp'); r.tick(r.h.plan.impactAt - 300);
      expect([...document.body.classList].sort(), style).toEqual(style === 'wrestle' ? ['duel-attacker-opp', 'duel-thrown-player'] : ['duel-attacker-opp']);
      r.h.cancel();
    }
  });

  it('the attack is over soon after its blow, at every size', () => {
    for (const [style, , player] of ATTACKS) for (const n of DAMAGE) { const p = play(player, n, 'player').h.plan; expect(p.endAt - p.impactAt, `${style} ${n}`).toBeLessThan(1600); }
  });

  it('a bigger hit never plays shorter than a smaller one up to the blow', () => {
    for (const [style, , player] of ATTACKS) {
      const lead = DAMAGE.map((n) => { const p = play(player, n, 'player').h.plan; return p.impactAt - p.startAt; });
      expect(lead, style).toEqual([...lead].sort((x, y) => x - y));
    }
  });
});

describe('sound', () => {
  const at = (def: AnyDef, i: number): PaintSound[] => def.sounds(tierOf(def, i));
  it('every sound is a recorded clip the game already has, and starts inside the attack', () => {
    const dir = join(__dirname, '../../audio');
    for (const [, def] of ATTACKS) for (let i = 0; i < 4; i++) for (const [t, clip] of at(def, i)) {
      expect(['mp3', 'wav', 'ogg'].some((x) => existsSync(join(dir, `${clip}.${x}`))), clip).toBe(true);
      expect(t).toBeGreaterThanOrEqual(0);
      expect(t).toBeLessThan(def.tiers[i]!.hit + def.after);
    }
  });
  it('Venom Volley never rings a bell: each heartbeat is a pair of low thumps', () => {
    for (let i = 0; i < 4; i++) {
      const cues = at(POISON as unknown as AnyDef, i);
      expect(cues.some(([, clip]) => /bell|chime|ding/.test(clip))).toBe(false);
      expect(cues.filter(([, clip]) => clip === 'fx/fireworks-thump')).toHaveLength(POISON.tiers[i]!.beats.length * 2);
    }
  });
});

describe("a portrait's transform", () => {
  it('moves the middle of the round picture to the pose, even when its box is taller than the picture', () => {
    // Box 73 px wide for 266 px on screen; the picture's middle sits 11 px above the box's.
    const m = { inv: 73 / 266, off: { x: 0, y: -11 } }, to = { x: 300, y: -200 };
    const [a, b, c, d, tx, ty] = /matrix\((.*)\)/.exec(poseMatrix({ s: 1.4, rot: 1, sq: 0.1, sa: 0.5 }, to, m)!)![1]!.split(', ').map(Number) as [number, number, number, number, number, number];
    expect(a * m.off.x + c * m.off.y + tx / m.inv - m.off.x).toBeCloseTo(to.x, 0);
    expect(b * m.off.x + d * m.off.y + ty / m.inv - m.off.y).toBeCloseTo(to.y, 0);
    expect(poseMatrix({ s: 1, rot: 0, sq: 0, sa: 0 }, { x: 0, y: 0 }, m)).toBeNull();
  });
});
