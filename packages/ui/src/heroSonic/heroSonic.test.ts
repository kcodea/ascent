// @vitest-environment jsdom
/**
 * THE SOUND BARRIER HERO ATTACK (a Rare; the attack_sonic cosmetic; the approved sketch: "the strike is visible
 * sound"): the shared tiers mapped onto TWO looks (Tiers 1-2: two pressure rings; Tiers 3-4 and a knockout: the sonic
 * boom); the tuner values; the pure plan (Tier 1's first ring a tick, the second THE impact; Tier 2's light FIRST and the
 * thump a beat later); the pure wavefront; the runner on the shared clock (the blow lands exactly ONCE; both directions;
 * replay; finish / cancel / unmount restore every portrait and the camera; reduced motion); the headless scene (pooled
 * sprites AND band meshes, bounded, drains, destroy leaves nothing).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Container, MeshSimple, Texture } from 'pixi.js';
import { HERO_ATTACK_TIER_THRESHOLDS, tierOf } from '../heroAttack/tiers';
import { DEV_HERO_ATTACK_CHOICES, HERO_ATTACK_STYLES } from '../heroBlast/heroAttackStyle';
import {
  HERO_SONIC_DEFAULTS, HERO_SONIC_RANGES, clampHeroSonicValue, heroSonicConfigJson, sanitizeHeroSonicConfig, sonicCameraAt,
  sonicCues, sonicLevel, sonicPlan, waveAt, wobbleAt, type HeroSonicConfig, type HeroSonicNumKey,
} from './heroSonicConfig';
import { BAND_SEG, HeroSonicScene, MAX_SONIC_BANDS, MAX_SONIC_SPRITES, type HeroSonicTextures } from './heroSonicScene';
import { playHeroSonic, type HeroSonicOptions } from './heroSonic';
import { SPEC } from '../HeroSonicTuner';
import { formationOf, leadInOf } from '../heroAttack/formationFixtures';

const W = Texture.WHITE;
const TEX: HeroSonicTextures = {
  glow: W, spark: W, streak: W, ring: W, beam: W, ribbonSoft: W, ribbonBody: W, sigil: W, star: W,
  waveGlow: W, waveCore: W, waveShade: W, shell: W,
};
const C = HERO_SONIC_DEFAULTS;
const plan = (total: number, o: { knockout?: boolean; reduced?: boolean } = {}) => sonicPlan({ total, distance: 1600, leadIn: leadInOf([total], o.reduced), ...o }, C);
const R = 80;

describe('the style', () => {
  it('is registered (the attack_sonic cosmetic, Sound Barrier, a Rare)', () => {
    expect(HERO_ATTACK_STYLES).toContain('sonic');
    expect(DEV_HERO_ATTACK_CHOICES).toContain('sonic');
  });
});

describe('the tiers: the shared four onto a Rare\'s two looks', () => {
  it('uses the shared thresholds, and maps shared Tiers 1-2 to Look 1, Tiers 3-4 to Look 2', () => {
    expect({ tier2At: C.tier2At, tier3At: C.tier3At, tier4At: C.tier4At }).toEqual(HERO_ATTACK_TIER_THRESHOLDS);
    for (let d = 0; d <= 60; d++) {
      const p = plan(d);
      expect(p.tier, `dmg ${d}`).toBe(tierOf(d));
      expect(p.level, `dmg ${d}`).toBe(tierOf(d) >= 3 ? 'big' : 'small');
    }
    expect([1, 2, 3, 4].map((t) => sonicLevel(t as 1 | 2 | 3 | 4))).toEqual(['small', 'small', 'big', 'big']);
  });

  it('a knockout plays the sonic boom whatever the number', () => {
    const p = plan(3, { knockout: true });
    expect(p.tier).toBe(4);
    expect(p.level).toBe('big');
    expect(p.coneAt).not.toBeNull();
  });
});

describe('the tuner values', () => {
  it('every shipped default sits inside its slider range, and colours are #rrggbb', () => {
    for (const [k, [min, max, step]] of Object.entries(HERO_SONIC_RANGES)) {
      const v = C[k as HeroSonicNumKey];
      expect(v, k).toBeGreaterThanOrEqual(min);
      expect(v, k).toBeLessThanOrEqual(max);
      expect(step, k).toBeGreaterThan(0);
    }
    for (const k of ['colorWave', 'colorCore', 'colorShade', 'colorVapour', 'colorPlayer', 'colorFoe'] as const) expect(C[k]).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('the shipped clips are the Sound Barrier\'s own (plus a shared smack)', () => {
    expect([C.sfxBreathClip, C.sfxWhoompClip, C.sfxBoomClip, C.sfxThumpClip]).toEqual(['fx/sonic-breath', 'fx/sonic-whoomp', 'fx/sonic-boom', 'fx/sonic-thump']);
  });

  it('clamps numbers into range; junk falls back; colours must be #rrggbb; unknown keys drop', () => {
    expect(clampHeroSonicValue('smallRings', 99)).toBe(4);
    expect(clampHeroSonicValue('lagMs', -3)).toBe(0);
    expect(clampHeroSonicValue('lagMs', 'abc')).toBe(C.lagMs);
    expect(clampHeroSonicValue('colorWave', '#ABCDEF')).toBe('#abcdef');
    expect(clampHeroSonicValue('colorWave', 'blue')).toBe(C.colorWave);
    expect(clampHeroSonicValue('nope' as keyof HeroSonicConfig, 1)).toBeUndefined();
    const s = sanitizeHeroSonicConfig({ bigRipples: 400, bogus: 1 });
    expect(s.bigRipples).toBe(5);
    expect('bogus' in s).toBe(false);
  });

  it('every config key has a control; Copy JSON drops the preview keys; the buttons sit on top; no Speed / Reduced motion', () => {
    const keys = new Set(SPEC.controls.map((c) => c.key));
    for (const k of Object.keys(C)) expect(keys.has(k as never), k).toBe(true);
    const json = JSON.parse(heroSonicConfigJson(C)) as Record<string, unknown>;
    expect(json.previewDamage).toBeUndefined();
    expect(json.smallRings).toBe(2);
    expect(SPEC.buttonsOnTop).toBe(true);
    expect(SPEC.controls.find((c) => c.key === 'attackStyle')?.options).toContain('sonic');
    const labels = (SPEC.actions ?? []).map((a) => a.label);
    expect(labels.filter((l) => /speed|reduced/i.test(l))).toEqual([]);
    for (const l of ['▶ You attack', '▶ Foe attacks', '▶ Tier 1 (3)', '▶ Tier 4 (40)', '▶ Foe tier 4 (40)']) expect(labels).toContain(l);
  });
});

describe('the plan', () => {
  it('LOOK 1: a breath, two rings close together; the first lands as a tick, the second IS the impact; short (a Rare)', () => {
    const p = plan(3);
    expect(p.launches).toHaveLength(2);
    expect(p.launches[1]! - p.launches[0]!).toBe(C.smallGapMs);
    expect(p.hits).toEqual([p.arrivals[0]]);
    expect(p.impactAt).toBe(p.arrivals[1]);
    expect(p.coneAt).toBeNull();
    expect(p.lightAt).toBeNull();
    expect(p.launches[0]! - p.chargeAt).toBe(C.smallReadyMs);
    expect(p.endAt - p.chargeAt).toBeLessThanOrEqual(1700);
    const kinds = sonicCues(p).map((q) => q.kind);
    expect(kinds.filter((k) => k === 'impact')).toHaveLength(1);
    expect(kinds.filter((k) => k === 'hit')).toHaveLength(1);
    expect(kinds.filter((k) => k === 'cone' || k === 'light')).toEqual([]);
    expect(kinds.indexOf('hit')).toBeLessThan(kinds.indexOf('impact'));
  });

  it('LOOK 2: the cone bursts just before ONE shock ring; the LIGHT lands first, THE THUMP a beat later', () => {
    const p = plan(14);
    expect(p.launches).toHaveLength(1);
    expect(p.hits).toEqual([]);
    expect(p.coneAt).toBe(p.launches[0]! - C.coneLeadMs);
    expect(p.lightAt).toBe(p.arrivals[0]);
    expect(p.impactAt - p.lightAt!).toBe(C.lagMs);
    expect(p.endAt - p.chargeAt).toBeLessThanOrEqual(2300);
    const kinds = sonicCues(p).map((q) => q.kind);
    expect(kinds).toEqual(['charge', 'cone', 'launch', 'light', 'impact', 'end']);
  });

  it('the flight scales gently with the distance (a phone board stays readable)', () => {
    const far = sonicPlan({ total: 3, distance: 1600, leadIn: 0 }, C);
    const near = sonicPlan({ total: 3, distance: 500, leadIn: 0 }, C);
    expect(near.flightMs).toBeLessThan(far.flightMs);
    expect(near.flightMs).toBeGreaterThanOrEqual(Math.round(far.flightMs * 0.6));
  });

  it('reduced motion: no rings; the blow lands at the end of the formation', () => {
    const p = plan(14, { reduced: true });
    expect(p.reduced).toBe(true);
    expect(p.launches).toEqual([]);
    expect(p.impactAt).toBe(leadInOf([14], true));
    expect(sonicCues(p).map((q) => q.kind)).toEqual(['impact', 'end']);
  });

  it('is deterministic', () => {
    expect(plan(14)).toEqual(plan(14));
    expect(plan(3)).toEqual(plan(3));
  });
});

describe('the wavefront and the camera', () => {
  it('a ring leaves just off the striker\'s rim, reaches the struck hero on its arrival beat, and fades through it', () => {
    const dist = 1400, ar = 90;
    const s = waveAt(0, 460, dist, ar, R, 2);
    expect(s.r).toBeCloseTo(ar * 1.02, 3);
    expect(s.alpha).toBe(0);
    const at = waveAt(460, 460, dist, ar, R, 2);
    expect(at.r).toBeCloseTo(dist, 3);
    expect(at.alpha).toBe(1);
    expect(waveAt(700, 460, dist, ar, R, 2).alpha).toBe(0);
    // It only ever grows, and the arc's half LENGTH lands at `span` struck radii.
    let last = 0;
    for (let t = 0; t <= 600; t += 10) { const f = waveAt(t, 460, dist, ar, R, 2); expect(f.r).toBeGreaterThanOrEqual(last); last = f.r; }
    expect(at.half * at.r).toBeCloseTo(R * 2, 3);
  });

  it('the camera pushes in through the breath, shudders on the impact and settles', () => {
    const p = plan(14);
    expect(sonicCameraAt(p, C, p.chargeAt - 10).zoom).toBe(1);
    expect(sonicCameraAt(p, C, p.launches[0]!).zoom).toBeGreaterThan(1.02);
    const shudder = sonicCameraAt(p, C, p.impactAt, { x: 1, y: 0 });
    expect(Math.abs(shudder.x)).toBeGreaterThan(Math.abs(shudder.y));
    expect(sonicCameraAt(p, C, p.impactAt + 3000).zoom).toBeCloseTo(1, 3);
  });

  it('the face wobble rings and dies away', () => {
    expect(wobbleAt(-1, 0.1, 9, 500)).toEqual({ skew: 0, squash: 0 });
    expect(Math.abs(wobbleAt(28, 0.1, 9, 500).skew)).toBeGreaterThan(0.05);
    expect(wobbleAt(600, 0.1, 9, 500)).toEqual({ skew: 0, squash: 0 });
  });
});

function manualFrames(): { frames: HeroSonicOptions['frames']; tick: (ms: number, step?: number) => void; hooked: () => number } {
  const fns: ((dt: number) => void)[] = [];
  return {
    frames: (fn) => { fns.push(fn); return () => { const i = fns.indexOf(fn); if (i >= 0) fns.splice(i, 1); }; },
    tick: (ms, step = 16) => { for (let t = 0; t < ms; t += step) [...fns].forEach((f) => f(step)); },
    hooked: () => fns.length,
  };
}

function run(over: Partial<HeroSonicOptions> = {}) {
  const f = manualFrames();
  const root = new Container();
  const onImpact = vi.fn();
  const onDone = vi.fn();
  const host = document.createElement('div');
  const camera = document.createElement('div');
  const attackerEl = document.createElement('div');
  const defenderEl = document.createElement('div');
  attackerEl.style.transform = 'translate(1px, 2px)';
  defenderEl.style.transform = 'scale(0.9)';
  document.body.append(host, camera);
  const h = playHeroSonic({
    formation: formationOf([3, 2, 4], 9), total: 9, side: 'player', attacker: { x: 100, y: 800 }, defender: { x: 1400, y: 150 }, defenderRadius: R,
    reduced: false, cfg: C, onImpact, onDone, frames: f.frames, textures: TEX, sound: false, safety: false,
    mount: (c) => { root.addChild(c); return () => root.removeChild(c); }, host, camera, attackerEl, defenderEl, ...over,
  });
  return { h, f, root, onImpact, onDone, host, camera, attackerEl, defenderEl };
}

describe('the runner (the shared clock)', () => {
  afterEach(() => { document.body.innerHTML = ''; });

  it('LOOK 1: the first ring is a tick, the blow lands EXACTLY ONCE on the second; everything is put back', () => {
    const { h, f, root, onImpact, onDone, host, camera, attackerEl, defenderEl } = run({ total: 3, formation: formationOf([3], 3) });
    expect(h.plan.level).toBe('small');
    expect(host.querySelector('.hblast.hsonic')).not.toBeNull();
    f.tick(h.plan.chargeAt + 40, 4);
    expect(h.scene!.breathing).toBe(true);
    expect(attackerEl.style.transform).toContain('scale(');
    f.tick(h.plan.launches[1]! - h.elapsed() + 8, 4);
    expect(h.scene!.breathing).toBe(false);
    expect(h.scene!.ringsInFlight).toBe(2);
    f.tick(h.plan.hits[0]! - h.elapsed() + 8, 4);
    expect(onImpact).not.toHaveBeenCalled();
    expect(defenderEl.style.transform).toContain('skewX(');
    f.tick(h.plan.impactAt - h.elapsed() - 12, 4);
    expect(onImpact).not.toHaveBeenCalled();
    f.tick(24, 4);
    expect(onImpact).toHaveBeenCalledTimes(1);
    expect(camera.style.transform).toContain('scale(');
    expect(host.querySelector('.hblast-hit')!.textContent).toBe('-3');
    f.tick(h.plan.endAt - h.elapsed() + 32, 8);
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onImpact).toHaveBeenCalledTimes(1);
    expect(host.querySelector('.hblast')).toBeNull();
    expect(camera.style.transform).toBe('');
    expect(attackerEl.style.transform).toBe('translate(1px, 2px)');
    expect(defenderEl.style.transform).toBe('scale(0.9)');
    f.tick(4000, 16);
    expect(f.hooked()).toBe(0);
    expect(root.children).toHaveLength(0);
  });

  it('LOOK 2: the cone bursts, the light lands with NO blow, and the blow lands once on the thump', () => {
    const { h, f, onImpact } = run({ total: 40, formation: formationOf([40], 40) });
    expect(h.plan.level).toBe('big');
    f.tick(h.plan.coneAt! - h.elapsed() + 8, 4);
    expect(h.scene!.coneOn).toBe(true);
    f.tick(h.plan.lightAt! - h.elapsed() + 8, 4);
    expect(onImpact).not.toHaveBeenCalled();
    f.tick(h.plan.impactAt - h.elapsed() - 12, 4);
    expect(onImpact).not.toHaveBeenCalled();
    f.tick(24, 4);
    expect(onImpact).toHaveBeenCalledTimes(1);
    f.tick(h.plan.endAt + 3000, 16);
    expect(onImpact).toHaveBeenCalledTimes(1);
    expect(f.hooked()).toBe(0);
  });

  it('works in both directions at every tier, within the sprite and band caps; the shudder follows the blow', () => {
    for (const side of ['player', 'opp'] as const) {
      for (const total of [3, 8, 12, 40]) {
        const a = side === 'player' ? { x: 100, y: 800 } : { x: 1400, y: 150 };
        const d = side === 'player' ? { x: 1400, y: 150 } : { x: 100, y: 800 };
        const { h, f, onImpact, defenderEl } = run({ side, attacker: a, defender: d, total, formation: formationOf([total], total) });
        let peak = 0, bands = 0;
        for (let t = 0; t < h.plan.impactAt + 400; t += 16) {
          f.tick(16, 16);
          peak = Math.max(peak, h.scene!.liveSprites);
          bands = Math.max(bands, h.scene!.liveBands);
          if (Math.abs(h.elapsed() - h.plan.impactAt - 30) < 9) {
            // Knocked along the blow: away from the striker.
            const m = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(defenderEl.style.transform)!;
            expect(Math.sign(+m[1]!), `${side} ${total}`).toBe(Math.sign(d.x - a.x));
          }
        }
        expect(onImpact, `${side} ${total}`).toHaveBeenCalledTimes(1);
        expect(peak).toBeLessThanOrEqual(MAX_SONIC_SPRITES);
        expect(bands).toBeGreaterThan(0);
        expect(bands).toBeLessThanOrEqual(MAX_SONIC_BANDS);
        h.cancel();
      }
    }
  });

  it('the camera is applied ONCE: the Pixi root stays at rest when the canvas already rides the camera element', () => {
    const camera = document.createElement('div');
    camera.appendChild(document.createElement('canvas'));
    const { h, f, root } = run({ camera, total: 40, formation: formationOf([40], 40) });
    f.tick(h.plan.impactAt + 20, 4);
    expect(h.mirrorsCamera).toBe(false);
    expect(camera.style.transform).toContain('scale(');
    const layer = root.children[0] as Container;
    expect(layer.scale.x).toBe(1);
    expect(layer.position.x).toBe(0);
    h.cancel();
  });

  it('finish() lands once and restores; cancel() never lands and restores mid-wobble; a replay plays the same', () => {
    const a = run({ total: 3, formation: formationOf([3], 3) });
    a.f.tick(a.h.plan.hits[0]! + 40, 8);
    expect(a.defenderEl.style.transform).toContain('skewX(');
    a.h.finish();
    expect(a.onImpact).toHaveBeenCalledTimes(1);
    a.h.finish();
    expect(a.onImpact).toHaveBeenCalledTimes(1);
    expect(a.defenderEl.style.transform).toBe('scale(0.9)');
    expect(a.attackerEl.style.transform).toBe('translate(1px, 2px)');
    expect(a.camera.style.transform).toBe('');
    expect(a.f.hooked()).toBe(0);
    const b = run({ total: 40, formation: formationOf([40], 40) });
    b.f.tick(b.h.plan.impactAt + 60, 8);
    b.h.cancel();
    expect(b.onImpact).toHaveBeenCalledTimes(1); // it had already landed; cancel adds nothing
    const c = run({ total: 40, formation: formationOf([40], 40) });
    c.f.tick(c.h.plan.coneAt! + 40, 8);
    c.h.cancel();
    expect(c.onImpact).not.toHaveBeenCalled();
    expect(c.f.hooked()).toBe(0);
    expect(c.root.children).toHaveLength(0);
    expect(c.attackerEl.style.transform).toBe('translate(1px, 2px)');
    expect(c.defenderEl.style.transform).toBe('scale(0.9)');
    expect(c.camera.style.transform).toBe('');
    const x = run({ total: 40, formation: formationOf([40], 40) });
    const y = run({ total: 40, formation: formationOf([40], 40) });
    expect(x.h.plan).toEqual(y.h.plan);
    x.f.tick(x.h.plan.impactAt + 60, 8); y.f.tick(y.h.plan.impactAt + 60, 8);
    expect(x.h.scene!.liveSprites).toBe(y.h.scene!.liveSprites);
    expect(x.h.scene!.liveBands).toBe(y.h.scene!.liveBands);
    x.h.cancel(); y.h.cancel();
  });

  it('reduced motion: no scene, no camera, no portrait moves; the blow still lands once', () => {
    const { h, f, onImpact, camera, attackerEl, defenderEl } = run({ reduced: true, total: 40, formation: formationOf([40], 40) });
    expect(h.scene).toBeNull();
    f.tick(h.plan.endAt + 100, 16);
    expect(onImpact).toHaveBeenCalledTimes(1);
    expect(camera.style.transform).toBe('');
    expect(attackerEl.style.transform).toBe('translate(1px, 2px)');
    expect(defenderEl.style.transform).toBe('scale(0.9)');
  });

  it('no textures (no 2D canvas): no scene, the blow still lands once', () => {
    const { h, f, onImpact } = run({ textures: null });
    expect(h.scene).toBeNull();
    f.tick(h.plan.endAt + 100, 16);
    expect(onImpact).toHaveBeenCalledTimes(1);
  });
});

describe('the scene (headless Pixi)', () => {
  const make = () => new HeroSonicScene(TEX, { wave: 0xa9d8ff, core: 0xffffff, shade: 0x0a0518, vapour: 0xe6f2ff, side: 0xcfe8ff },
    { echoes: 3, shade: 0.3, motes: 14, rippleMs: 620, rippleReach: 1.5, flash: 0.75 }, 1, 7);

  it('a band mesh stays under the 100-vertex batch limit', () => {
    expect(2 * (BAND_SEG + 1)).toBeLessThan(100);
  });

  it('pools sprites AND band meshes, stays under the caps, drains, and destroy leaves nothing', () => {
    const scene = make();
    const a = { x: 200, y: 850 }, d = { x: 1500, y: 180 };
    const once = (): void => {
      scene.startBreath(a, 90, 300, 1);
      for (let i = 0; i < 20; i++) scene.update(16);
      scene.burstCone(a, d, 90, { durMs: 640, reach: 2.6, spread: 0.62, streaks: 16 });
      scene.launch(a, d, { ar: 90, radius: R, flightMs: 500, span: 2.6, thick: 1.7, big: true });
      for (let t = 0; t < 500; t += 16) scene.update(16);
      scene.light(d, R);
      for (let t = 0; t < 300; t += 16) scene.update(16);
      scene.impact(d, R, -0.5, { big: true, ripples: 5 });
      expect(scene.liveSprites).toBeLessThanOrEqual(MAX_SONIC_SPRITES);
      expect(scene.liveBands).toBeLessThanOrEqual(MAX_SONIC_BANDS);
      let alive = true;
      for (let i = 0; i < 400 && alive; i++) alive = scene.update(16);
      expect(alive).toBe(false);
      expect(scene.liveSprites).toBe(0);
      expect(scene.liveBands).toBe(0);
    };
    once();
    const sprites = scene.pooledSprites, bands = scene.pooledBands;
    once();
    expect(scene.pooledSprites).toBe(sprites); // reused, not grown
    expect(scene.pooledBands).toBe(bands);
    const meshes = scene.root.children.flatMap((l) => l.children).filter((c) => c instanceof MeshSimple);
    expect(meshes.length).toBe(bands);
    scene.destroy();
    expect(scene.root.destroyed).toBe(true);
    expect(meshes.every((m) => m.destroyed)).toBe(true);
  });

  it('a cancel mid-flight drops every band and sprite at once', () => {
    const scene = make();
    scene.startBreath({ x: 0, y: 0 }, 90, 300, 0);
    scene.launch({ x: 0, y: 0 }, { x: 1000, y: 0 }, { ar: 90, radius: R, flightMs: 400, span: 2, thick: 1, big: false });
    scene.hit({ x: 1000, y: 0 }, R, 0, { strength: 1, ripples: 3 });
    for (let i = 0; i < 5; i++) scene.update(16);
    expect(scene.liveBands).toBeGreaterThan(0);
    scene.clear();
    expect(scene.liveBands).toBe(0);
    expect(scene.liveSprites).toBe(0);
    expect(scene.update(16)).toBe(false);
    scene.destroy();
  });
});
