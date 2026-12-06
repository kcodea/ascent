// @vitest-environment jsdom
/**
 * THE PING PONG HERO ATTACK (a meme; four looks): the shared tiers onto the four looks (the serve, the drop shot, the
 * smash, match point); the tuner values; the pure plan (the blow lands ONCE: the ball in the target's face; the rally,
 * the returns, the lunge and the lob never touch it); the geometry (the hero's spots on screen even from a corner, the
 * net in the middle); THE RALLY MEETS THE PADDLES (every shot leaves from a paddle head and every return arrives at the
 * paddle, wherever the hero has moved to); the hero shuffles round the board and comes home; the ball's path is
 * continuous; the scoreboard flips on the hit and the GAME! stamp waits for the rings; the runner (the portrait's
 * transform, opacity and z-order restored exactly on the end, finish, cancel and the safety timer; everything it draws
 * hidden; the camera applied once; both directions; reduced motion); the scene.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Container, Texture } from 'pixi.js';
import { HERO_ATTACK_TIER_THRESHOLDS, tierOf } from '../heroAttack/tiers';
import { DEV_HERO_ATTACK_CHOICES } from '../heroBlast/heroAttackStyle';
import {
  HERO_PONG_CLIP_KEYS, HERO_PONG_DEFAULTS, HERO_PONG_RANGES, clampHeroPongValue, gameStampAt, heroContact, heroGround, heroPaddle, heroPongConfigJson,
  makePongCtx, netAt, pongBall, pongCameraAt, pongCues, pongGeo, pongKind, pongPlan, pongPose, ringsLifeMs, scoreAt, shotEnds, smashFrom, targetContact,
  targetPaddle, type HeroPongNumKey,
} from './heroPongConfig';
import { HeroPongScene, MAX_PONG_SPRITES, MAX_WORDS, type HeroPongTextures, type PongWord } from './heroPongScene';
import { playHeroPong, type HeroPongOptions } from './heroPong';
import { SPEC } from '../HeroPongTuner';
import { formationOf, leadInOf } from '../heroAttack/formationFixtures';

const W = Texture.WHITE;
const WORDS: PongWord[] = ['pok', 'pik', 'tok', 'tik', 'bonk', 'tap', 'drop', 'plink', 'plk', 'boop', 'smash', 'mega'];
const TEX: HeroPongTextures = {
  glow: W, spark: W, streak: W, ring: W, beam: W, ribbonSoft: W, ribbonBody: W, sigil: W, star: W,
  ball: W, shadow: W, net: W, heroPaddle: W, foePaddle: W, halfL: W, halfR: W, stamp: W, score: W, ten: W, eleven: W,
  words: Object.fromEntries(WORDS.map((w) => [w, W])) as Record<PongWord, Texture>,
};
const C = HERO_PONG_DEFAULTS;
const plan = (total: number, o: { knockout?: boolean; reduced?: boolean } = {}) => pongPlan({ total, leadIn: leadInOf([total], o.reduced), ...o }, C);
const A = { x: 960, y: 900 }, D = { x: 960, y: 200 };
const R = 80;
const FRAME = { x0: 0, y0: 0, x1: 1920, y1: 1080 };
const TOTALS = [3, 8, 14, 40];
const ctxOf = (total: number, a = A, d = D, frame = FRAME) => {
  const p = plan(total);
  return makePongCtx(p, pongGeo(a, d, R, R, frame, C), C, a, d, R, R, frame);
};
const dist = (p: { x: number; y: number }, q: { x: number; y: number }): number => Math.hypot(p.x - q.x, p.y - q.y);
const inFrame = (p: { x: number; y: number }, f = FRAME, m = 0) => p.x >= f.x0 + m - 0.01 && p.x <= f.x1 - m + 0.01 && p.y >= f.y0 + m - 0.01 && p.y <= f.y1 - m + 0.01;

describe('the tiers: the shared four onto the four looks', () => {
  it('uses the shared thresholds; Tier 1 serve, Tier 2 drop shot, Tier 3 smash, Tier 4 match point; a knockout plays match point', () => {
    expect({ tier2At: C.tier2At, tier3At: C.tier3At, tier4At: C.tier4At }).toEqual(HERO_ATTACK_TIER_THRESHOLDS);
    for (let d = 0; d <= 60; d++) expect(plan(d).kind, `dmg ${d}`).toBe(pongKind(tierOf(d)));
    expect([1, 2, 3, 4].map((t) => pongKind(t as 1 | 2 | 3 | 4))).toEqual(['serve', 'drop', 'smash', 'match']);
    expect(plan(2, { knockout: true })).toMatchObject({ tier: 4, kind: 'match' });
  });
});

describe('the tuner values', () => {
  it('defaults in range; clamping; every key has a control; Copy JSON; buttons on top; a clip row per sound', () => {
    for (const [k, [min, max]] of Object.entries(HERO_PONG_RANGES)) {
      const v = C[k as HeroPongNumKey];
      expect(v, k).toBeGreaterThanOrEqual(min);
      expect(v, k).toBeLessThanOrEqual(max);
    }
    expect(clampHeroPongValue('lobHeight', 99)).toBe(6);
    expect(clampHeroPongValue('colorBall', 'nope')).toBe(C.colorBall);
    const keys = new Set(SPEC.controls.map((c) => c.key));
    for (const k of Object.keys(C)) expect(keys.has(k as never), k).toBe(true);
    expect(JSON.parse(heroPongConfigJson(C)).previewDamage).toBeUndefined();
    expect(SPEC.buttonsOnTop).toBe(true);
    expect((SPEC.actions ?? []).map((a) => a.label).filter((l) => /speed|reduced motion/i.test(l))).toEqual([]);
    expect(DEV_HERO_ATTACK_CHOICES).toContain('pong');
    for (const k of HERO_PONG_CLIP_KEYS) {
      expect(keys.has(k as never), k).toBe(true);
      expect(keys.has(k.replace('Clip', 'Gain') as never), k).toBe(true);
      expect(keys.has(k.replace('Clip', 'Rate') as never), k).toBe(true);
    }
  });

  it('the sounds: its own paddle pok, table tik and smash, shared sports clips for the crowd; every default clip exists', async () => {
    expect(C.sfxPaddleClip).toBe('fx/pong-paddle');
    expect(C.sfxTableClip).toBe('fx/pong-table');
    expect(C.sfxSmashClip).toBe('fx/pong-smash');
    const { existsSync } = await import('node:fs');
    const { resolve } = await import('node:path');
    for (const k of HERO_PONG_CLIP_KEYS) {
      const id = C[k];
      const base = resolve(__dirname, '../audio', id);
      expect(existsSync(`${base}.mp3`) || existsSync(`${base}.wav`), `${k} = ${id}`).toBe(true);
    }
  });
});

describe('the plan', () => {
  it('every tier: exactly one impact cue, the charge first, the end last, in time order', () => {
    for (const total of TOTALS) {
      const p = plan(total);
      const cues = pongCues(p);
      expect(cues.filter((q) => q.kind === 'impact'), `${total}`).toHaveLength(1);
      expect(cues[0]!.kind).toBe('charge');
      expect(cues[cues.length - 1]!.kind).toBe('end');
      expect(p.startAt).toBeLessThan(p.impactAt);
      expect(p.impactAt).toBeLessThanOrEqual(p.endAt);
      expect(p.homeEnd).toBeLessThanOrEqual(p.endAt);
      for (let i = 1; i < cues.length; i++) expect(cues[i]!.at).toBeGreaterThanOrEqual(cues[i - 1]!.at);
      // Every shot follows the last, and the hero's hits are all before the impact.
      for (let i = 1; i < p.shots.length; i++) expect(p.shots[i]!.t0).toBe(p.shots[i - 1]!.t1);
      for (const ct of p.contacts) expect(ct).toBeLessThan(p.impactAt);
    }
  });

  it('Tier 1 THE SERVE: one serve, one bounce, the impact as it reaches the face; no net', () => {
    const p = plan(3);
    expect(p.shots).toHaveLength(1);
    expect(p.bounces).toHaveLength(1);
    expect(p.impactAt).toBe(p.shots[0]!.t1);
    expect(p.netAt).toBeNull();
    expect(p.drop ?? p.smash ?? p.lob).toBeNull();
  });

  it('Tier 2 THE DROP SHOT: the serve and one return, then the drop shot lands and dribbles into the face (the impact)', () => {
    const p = plan(8);
    expect(p.shots.map((s) => s.from)).toEqual(['A', 'T']);
    expect(p.drop!.t0).toBe(p.shots[1]!.t1);
    expect(p.drop!.land).toBeGreaterThan(p.drop!.t0);
    expect(p.impactAt).toBe(p.drop!.t1);
    // The landing and three shrinking hops (plink, plink, plk) before the face.
    expect(p.bounces.filter((b) => b >= p.drop!.land)).toHaveLength(4);
    expect(pongCues(p).some((q) => q.kind === 'lunge' && q.at < p.drop!.land)).toBe(true);
  });

  it('Tier 3 THE SMASH: an even rally that speeds up (the last return comes back to the hero), then the smash, stuck, popped out', () => {
    const p = plan(14);
    expect(p.shots.length % 2).toBe(0);
    expect(p.shots[p.shots.length - 1]!.from).toBe('T');
    const durs = p.shots.map((s) => s.t1 - s.t0);
    for (let i = 1; i < durs.length; i++) expect(durs[i]!).toBeLessThanOrEqual(durs[i - 1]!);
    expect(durs[durs.length - 1]!).toBeLessThan(durs[0]!);
    expect(p.smash!.t0).toBe(p.shots[p.shots.length - 1]!.t1);
    expect(p.impactAt).toBe(p.smash!.t1);
    expect(p.popAt).toBe(p.impactAt + C.stickMs);
    expect(p.lob).toBeNull();
  });

  it('Tier 4 MATCH POINT: an odd rally (the last shot to the target), the slow lob back, the MEGA SMASH; the GAME! stamp waits for the shock rings to fade', () => {
    const p = plan(40);
    expect(p.shots.length % 2).toBe(1);
    expect(p.shots.length).toBeGreaterThan(plan(14).shots.length);
    expect(p.lob!.t0).toBe(p.shots[p.shots.length - 1]!.t1);
    expect(p.lob!.t1 - p.lob!.t0).toBe(C.lobMs);
    expect(p.smash!.t0).toBe(p.lob!.t1);
    expect(p.impactAt).toBe(p.smash!.t1);
    expect(p.gameAt!).toBeGreaterThanOrEqual(p.impactAt + ringsLifeMs(p.rings));
    expect(p.gameAt!).toBeGreaterThanOrEqual(p.impactAt + C.gameDelayMs);
    expect(p.homeAt).toBeGreaterThan(p.gameAt!);
  });

  it('reduced motion: no rally, the impact on the shared reduced beat', () => {
    const p = plan(40, { reduced: true });
    expect(p.shots).toEqual([]);
    expect(pongCues(p).map((q) => q.kind)).toEqual(['impact', 'end']);
  });
});

describe('the geometry and the shuffle', () => {
  it('every spot the hero visits stays on screen (even from a corner) and never crowds the target', () => {
    const cases = [[A, D], [{ x: 40, y: 1040 }, { x: 1880, y: 40 }], [{ x: 1830, y: 90 }, { x: 700, y: 900 }], [{ x: 300, y: 540 }, { x: 1600, y: 540 }]] as const;
    for (const [a, d] of cases) {
      const g = pongGeo(a, d, R, R, FRAME, C);
      for (const sp of g.spots) {
        const at = { x: a.x + sp.x, y: a.y + sp.y };
        expect(inFrame(at, FRAME, R * 1.1 - 0.5), JSON.stringify(at)).toBe(true);
        expect(dist(at, d)).toBeGreaterThan(R * 3.5);
      }
      expect(inFrame(g.score)).toBe(true);
      expect(inFrame(g.game)).toBe(true);
      expect(g.hit).toEqual(d);
    }
  });

  it('the hero shuffles to a NEW spot for its hits (a hop and a tilt on the way), and is back in its slot at the end', () => {
    for (const total of [8, 14, 40]) {
      const x = ctxOf(total);
      const p = x.p;
      const spots = p.contacts.map((ct) => heroGround(x, ct));
      expect(dist(spots[0]!, A), `${total}: the first hit is away from the slot`).toBeGreaterThan(R * 0.5);
      // Every hit that comes after a long enough gap is from a new spot.
      for (let i = 1; i < spots.length; i++) {
        if (p.contacts[i]! - p.contacts[i - 1]! >= C.minMoveMs) expect(dist(spots[i]!, spots[i - 1]!), `${total} hit ${i}`).toBeGreaterThan(R * 0.5);
      }
      // It is still on each hit (it arrives first).
      for (const ct of p.contacts) expect(dist(heroGround(x, ct), heroGround(x, ct - 16))).toBeLessThan(R * 0.08);
      let hopped = 0;
      for (let t = p.chargeAt; t < p.homeEnd; t += 8) { const ps = pongPose(p, x.keys, C, R, t); if (ps.air > 0.5 && Math.abs(ps.rot) > 1) hopped++; }
      expect(hopped).toBeGreaterThan(3);
      const end = pongPose(p, x.keys, C, R, p.endAt);
      expect(end).toMatchObject({ x: 0, y: 0, air: 0 });
    }
  });
});

describe('the rally meets the paddles (the ball always leaves from a paddle and arrives at one, wherever the hero has moved)', () => {
  const H = C.hold * R;
  it('every shot leaves from the striker\'s paddle head and every return reaches the hero\'s paddle head, in both directions', () => {
    for (const [a, d] of [[A, D], [D, A], [{ x: 500, y: 850 }, { x: 1500, y: 260 }]] as const) {
      for (const total of [8, 14, 40]) {
        const x = ctxOf(total, a, d);
        const p = x.p;
        p.shots.forEach((s, i) => {
          const b0 = pongBall(x, s.t0);
          const paddle0 = s.from === 'A' ? heroPaddle(x, pongPose(p, x.keys, C, R, s.t0), s.t0) : targetPaddle(x, s.t0);
          expect(dist(b0, paddle0), `${total} shot ${i} leaves the paddle`).toBeLessThan(R * 0.05);
          const e = shotEnds(x, i);
          const arrive = s.from === 'A' ? targetContact(x, s.t1) : heroContact(x, s.t1);
          expect(dist(e.to, arrive)).toBeLessThan(0.01);
          const near = pongBall(x, s.t1 - 0.01);
          expect(dist(near, { x: arrive.x, y: arrive.y - H }), `${total} shot ${i} arrives at the paddle`).toBeLessThan(R * 0.05);
        });
        if (p.smash) {
          const f = smashFrom(x);
          const b = pongBall(x, p.smash.t0);
          const paddle = heroPaddle(x, pongPose(p, x.keys, C, R, p.smash.t0), p.smash.t0);
          expect(dist(b, { x: f.g.x, y: f.g.y - f.h })).toBeLessThan(0.5);
          expect(dist(b, paddle), `${total} the smash leaves the (giant) paddle`).toBeLessThan(R * 0.05);
        }
      }
    }
  });

  it('the ball\'s path is continuous (no jumps between the toss, the shots, the drop, the lob and the smash) until the impact', () => {
    for (const total of TOTALS) {
      const x = ctxOf(total);
      const p = x.p;
      let prev = pongBall(x, p.tossAt + 1);
      for (let t = p.tossAt + 2; t < p.impactAt - 1; t += 1) {
        const b = pongBall(x, t);
        expect(b.visible, `${total} @${t}`).toBe(true);
        // A smash covers about 7 px per ms; anything faster would be a teleport.
        expect(dist(b, prev), `${total} @${t}`).toBeLessThan(R * 0.25);
        prev = b;
      }
    }
  });

  it('the ball reaches the target on the impact: the face on Tiers 1-2, the centre on Tiers 3-4 (stuck there for a beat, then out)', () => {
    for (const total of TOTALS) {
      const x = ctxOf(total);
      const p = x.p;
      const b = pongBall(x, p.impactAt - 0.01);
      expect(dist({ x: b.gx, y: b.gy }, D), `${total}`).toBeLessThan(R * 1.01);
    }
    const x = ctxOf(14);
    const stuck = pongBall(x, x.p.impactAt + 100);
    expect(stuck.stuck).toBe(true);
    expect(dist(stuck, D)).toBeLessThan(0.5);
    expect(pongBall(x, x.p.popAt! + C.popMs + 5).visible).toBe(false);
  });
});

describe('the net, the scoreboard, the stamp and the camera', () => {
  it('the net pops up from Tier 2 and is down by the end; Tier 1 has none', () => {
    expect(netAt(plan(3), 3000).alpha).toBe(0);
    for (const total of [8, 14, 40]) {
      const p = plan(total);
      expect(netAt(p, p.startAt).rise).toBeGreaterThan(0.9);
      expect(netAt(p, p.endAt).alpha).toBe(0);
    }
  });

  it('Tier 4: the score reads 10 until the MEGA SMASH, then flips to 11; the stamp shows only after the impact; the camera pushes in and settles', () => {
    const p = plan(40);
    expect(scoreAt(p, p.startAt).alpha).toBe(1);
    expect(scoreAt(p, p.impactAt - 1).eleven).toBe(false);
    expect(scoreAt(p, p.impactAt + 200).eleven).toBe(true);
    expect(scoreAt(plan(14), 3000).alpha).toBe(0);
    expect(gameStampAt(p, p.impactAt + 10).alpha).toBe(0);
    expect(gameStampAt(p, p.gameAt! + 300).alpha).toBe(1);
    const cam = pongCameraAt(p, C, p.impactAt, { x: 0, y: -1 });
    expect(cam.zoom).toBeGreaterThan(1.05);
    expect(pongCameraAt(p, C, p.endAt, { x: 0, y: -1 }).zoom).toBeCloseTo(1, 3);
    expect(pongCameraAt(p, C, p.chargeAt, { x: 0, y: -1 }).zoom).toBe(1);
  });

  it('the target\'s paddle: none on Tier 1, lunges toward the drop shot on Tier 2, gone (snapped) from the Tier 4 impact', () => {
    expect(targetPaddle(ctxOf(3), 3000).visible).toBe(false);
    const x2 = ctxOf(8);
    const rest = targetPaddle(x2, x2.p.drop!.t0);
    const lunge = targetPaddle(x2, x2.p.drop!.land + 60);
    expect(dist(lunge, D)).toBeGreaterThan(dist(rest, D) + R * 0.5);
    const x4 = ctxOf(40);
    expect(targetPaddle(x4, x4.p.impactAt - 1).visible).toBe(true);
    expect(targetPaddle(x4, x4.p.impactAt).visible).toBe(false);
    // The hero's paddle grows huge for the MEGA SMASH and is back to size after.
    const pz = (t: number) => heroPaddle(x4, pongPose(x4.p, x4.keys, C, R, t), t).scale;
    expect(pz(x4.p.smash!.t0)).toBeCloseTo(C.giantPaddle, 1);
    expect(pz(x4.p.homeAt)).toBeCloseTo(1, 2);
  });
});

function manualFrames(): { frames: HeroPongOptions['frames']; tick: (ms: number, step?: number) => void; hooked: () => number } {
  const fns: ((dt: number) => void)[] = [];
  return {
    frames: (fn) => { fns.push(fn); return () => { const i = fns.indexOf(fn); if (i >= 0) fns.splice(i, 1); }; },
    tick: (ms, step = 16) => { for (let t = 0; t < ms; t += step) [...fns].forEach((f) => f(step)); },
    hooked: () => fns.length,
  };
}

function tickTo(r: { h: { elapsed(): number; done: boolean }; f: { tick: (ms: number, step?: number) => void } }, t: number, step = 4): void {
  for (let i = 0; i < 20000 && !r.h.done && r.h.elapsed() < t; i++) r.f.tick(step, step);
}

function run(over: Partial<HeroPongOptions> = {}) {
  const f = manualFrames();
  const root = new Container();
  const onImpact = vi.fn();
  const onDone = vi.fn();
  const host = document.createElement('div');
  const camera = document.createElement('div');
  const attackerEl = document.createElement('div');
  const defenderEl = document.createElement('div');
  attackerEl.style.transform = 'translateX(3px)';
  attackerEl.style.opacity = '0.95';
  camera.append(attackerEl, defenderEl);
  document.body.append(host, camera);
  const h = playHeroPong({
    formation: formationOf([3, 2, 4], 9), total: 9, side: 'player', attacker: { x: 960, y: 900 }, defender: { x: 960, y: 200 }, defenderRadius: R, attackerRadius: R,
    reduced: false, cfg: C, onImpact, onDone, frames: f.frames, textures: TEX, sound: false, safety: false,
    mount: (c) => { root.addChild(c); return () => root.removeChild(c); }, host, camera, attackerEl, defenderEl, ...over,
  });
  return { h, f, root, onImpact, onDone, host, camera, attackerEl, defenderEl };
}

/** The portrait and the page are back EXACTLY as they were, and nothing of the attack is left drawing. */
function expectRestored(r: ReturnType<typeof run>, zClass = 'duel-attacker-player'): void {
  expect(r.attackerEl.style.transform).toBe('translateX(3px)');
  expect(r.attackerEl.style.opacity).toBe('0.95');
  expect(r.defenderEl.style.transform).toBe('');
  expect(r.camera.style.transform).toBe('');
  expect(document.body.classList.contains(zClass)).toBe(false);
  expect(r.host.querySelector('.hblast')).toBeNull();
  expect(r.h.scene?.ownVisible ?? false).toBe(false);
}

describe('the runner (the shared clock, the portrait restored on every exit)', () => {
  afterEach(() => { document.body.innerHTML = ''; document.body.className = ''; });

  it('Tier 4: the rally, the lob and the smash never land it; the blow lands ONCE on the hit; the portrait moved, raised, and is put back EXACTLY at the end', () => {
    const r = run({ total: 40, formation: formationOf([40], 40) });
    const { h, f, onImpact, onDone } = r;
    expect(r.host.querySelector('.hblast.hpong')).not.toBeNull();
    let moved = false;
    for (let i = 0; i < 4000 && h.elapsed() < h.plan.impactAt - 8; i++) {
      f.tick(4, 4);
      if (r.attackerEl.style.transform.includes('translate(')) moved = true;
      if (h.elapsed() < h.plan.impactAt) expect(r.defenderEl.style.transform, `before the hit @${Math.round(h.elapsed())}`).toBe('');
    }
    expect(moved).toBe(true);
    expect(onImpact).not.toHaveBeenCalled();
    expect(document.body.classList.contains('duel-attacker-player')).toBe(true);
    expect(h.scene!.ownVisible).toBe(true);
    tickTo(r, h.plan.impactAt + 12);
    expect(onImpact).toHaveBeenCalledTimes(1);
    expect(r.host.querySelector('.hblast-hit')!.textContent).toBe('-40');
    expect(r.defenderEl.style.transform).toContain('translate(');
    tickTo(r, h.plan.endAt + 32, 8);
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onImpact).toHaveBeenCalledTimes(1);
    expectRestored(r);
    f.tick(4000, 16);
    expect(f.hooked()).toBe(0);
    expect(r.root.children).toHaveLength(0);
  });

  it('cancel() mid-rally, finish() mid-drop-shot and the safety timer each put the portrait back exactly (cancel never lands)', () => {
    const a = run({ total: 14, formation: formationOf([14], 14) });
    tickTo(a, a.h.plan.shots[2]!.t0 - 60);
    expect(a.attackerEl.style.transform).toContain('translate(');
    a.h.cancel();
    expect(a.onImpact).not.toHaveBeenCalled();
    expectRestored(a);
    expect(a.f.hooked()).toBe(0);
    document.body.innerHTML = '';

    const b = run({ total: 8, formation: formationOf([8], 8), side: 'opp', attacker: { x: 960, y: 200 }, defender: { x: 960, y: 900 } });
    tickTo(b, b.h.plan.drop!.land);
    b.h.finish();
    expect(b.onImpact).toHaveBeenCalledTimes(1);
    expectRestored(b, 'duel-attacker-opp');
    document.body.innerHTML = '';

    vi.useFakeTimers();
    try {
      const c = run({ total: 40, formation: formationOf([40], 40), safety: true });
      tickTo(c, c.h.plan.lob!.t0 + 20);
      vi.advanceTimersByTime(c.h.plan.endAt + 3000);
      expect(c.onImpact).toHaveBeenCalledTimes(1);
      expect(c.h.done).toBe(true);
      expectRestored(c);
    } finally { vi.useRealTimers(); }
  });

  it('an unmount mid-attack (Recruit cancels the handle) leaves no transform, no class and nothing drawn behind, at every tier', () => {
    for (const total of TOTALS) {
      const r = run({ total, formation: formationOf([total], total) });
      tickTo(r, (r.h.plan.impactAt + r.h.plan.startAt) / 2);
      r.h.cancel();
      expectRestored(r);
      expect(r.f.hooked()).toBe(0);
      expect(r.root.children, `${total}`).toHaveLength(0);
      document.body.innerHTML = '';
    }
  });

  it('both directions at every tier, within the caps, the blow once; the camera applied once; a replay is identical; reduced motion', () => {
    for (const side of ['player', 'opp'] as const) {
      for (const total of TOTALS) {
        const a = side === 'player' ? { x: 700, y: 900 } : { x: 1830, y: 90 };
        const d = side === 'player' ? { x: 1830, y: 90 } : { x: 700, y: 900 };
        const r = run({ side, attacker: a, defender: d, total, formation: formationOf([total], total) });
        let peak = 0, words = 0;
        for (let i = 0; i < 3000 && !r.h.done; i++) { r.f.tick(16, 16); peak = Math.max(peak, r.h.scene!.liveSprites); words = Math.max(words, r.h.scene!.liveWords); }
        expect(r.onImpact, `${side} ${total}`).toHaveBeenCalledTimes(1);
        expect(peak, `${side} ${total}`).toBeLessThanOrEqual(MAX_PONG_SPRITES);
        expect(words, `${side} ${total}`).toBeLessThanOrEqual(MAX_WORDS);
        expect(words, `${side} ${total}: it talks`).toBeGreaterThan(0);
        expectRestored(r, side === 'opp' ? 'duel-attacker-opp' : 'duel-attacker-player');
        r.h.cancel();
        document.body.innerHTML = '';
      }
    }
    const camera = document.createElement('div');
    camera.appendChild(document.createElement('canvas'));
    const c = run({ camera, total: 40, formation: formationOf([40], 40) });
    tickTo(c, c.h.plan.impactAt + 20);
    expect(c.h.mirrorsCamera).toBe(false);
    expect((c.root.children[0] as Container).scale.x).toBe(1);
    c.h.cancel();
    const x = run({ total: 40, formation: formationOf([40], 40) });
    const y = run({ total: 40, formation: formationOf([40], 40) });
    expect(x.h.plan).toEqual(y.h.plan);
    expect(x.h.geo).toEqual(y.h.geo);
    x.h.cancel(); y.h.cancel();
    const r = run({ reduced: true });
    expect(r.h.scene).toBeNull();
    r.f.tick(r.h.plan.endAt + 100, 16);
    expect(r.onImpact).toHaveBeenCalledTimes(1);
    expect(r.attackerEl.style.transform).toBe('translateX(3px)');
  });

  it('the clock never slows: real time played equals the plan', () => {
    const r = run({ total: 40, formation: formationOf([40], 40) });
    let realMs = 0;
    for (let i = 0; i < 6000 && !r.h.done; i++) { r.f.tick(4, 4); realMs += 4; }
    expect(r.onImpact).toHaveBeenCalledTimes(1);
    expect(realMs).toBeLessThanOrEqual(Math.ceil(r.h.plan.endAt / 4) * 4 + 4);
  });
});

describe('the scene (headless Pixi)', () => {
  it('pools, stays under the caps, hides its own objects, drains, and destroy leaves nothing', () => {
    const scene = new HeroPongScene(TEX, { ball: 0xffffff, flash: 0xfff6e6, fire: 0xff7a1f, game: 0xff3b3b, side: 0xffcf5a },
      { ballSize: 0.34, paddleSize: 0.95, wordSize: 1, scoreSize: 1, fireSize: 1 }, R, R, 1, 9);
    const ball = { visible: true, x: 10, y: 10, gx: 10, gy: 30, h: 20, scale: 1, alpha: 1, squash: 0.1, rot: 0, fast: true, fire: 1, stuck: false };
    scene.setBall(ball, 1);
    scene.setHeroShadow({ x: 0, y: 0 }, 0.6);
    scene.setNet({ x: 500, y: 500 }, 160, 60, 0.2, 1, 1);
    scene.setPaddle('A', { visible: true, x: 5, y: 5, rot: 0.3, scale: 2, alpha: 1 });
    scene.setPaddle('T', { visible: true, x: 50, y: 5, rot: -0.3, scale: 1, alpha: 1 });
    scene.setScore({ x: 300, y: 300 }, 1, 1, true, 0.5, 1.4);
    scene.setStamp({ x: 400, y: 300 }, 1, 2);
    expect(scene.ownVisible).toBe(true);
    for (let i = 0; i < 4; i++) {
      for (const w of WORDS) scene.word(w, A, 40, 0xffffff, 0.1, 500, FRAME);
      scene.trail(ball); scene.trail({ ...ball, fire: 0 }); scene.paddleHit(A, 2); scene.bounce(A, 1); scene.whoosh(A, { x: 0, y: -1 }, 1.4); scene.pop(D);
      scene.snap({ visible: true, x: 5, y: 5, rot: 0.2, scale: 1, alpha: 1 }, { x: 0, y: -1 });
      scene.impact(D, { x: 0, y: -1 }, { burst: 3, rings: 6, fire: true, soft: false });
    }
    expect(scene.liveSprites).toBeLessThanOrEqual(MAX_PONG_SPRITES);
    expect(scene.liveWords).toBeLessThanOrEqual(MAX_WORDS);
    scene.hideOwn();
    expect(scene.ownVisible).toBe(false);
    for (let i = 0; i < 4; i++) scene.word('pok', A, 40, 0xffffff, 0, 300, null);
    let alive = true;
    for (let i = 0; i < 400 && alive; i++) alive = scene.update(16);
    expect(alive).toBe(false);
    expect(scene.liveSprites).toBe(0);
    expect(scene.liveWords).toBe(0);
    scene.destroy();
    expect(scene.root.destroyed).toBe(true);
  });
});
