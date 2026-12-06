// @vitest-environment jsdom
/**
 * THE INKSTROKE HERO ATTACK (a Rare, built 2026-12-06): the shared tiers mapped onto TWO looks (Tiers 1-2 `cross`,
 * Tiers 3-4 `flood`, a knockout `flood`); the tuner values; the pure plan (Look 1: two strokes, the second THE impact;
 * Look 2: both strokes are ticks, then the flood, the white cut and THE impact on the shatter); the pure geometry (the
 * strokes centred on the struck portrait, laid relative to the blow so the two sides mirror); the runner on the shared
 * clock (the blow lands exactly ONCE; both directions; replay; finish / cancel; cleanup and restore on every exit; the
 * camera applied once); reduced motion; the headless scene (pooled, bounded, drains, destroy leaves nothing).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Container, Texture } from 'pixi.js';
import { HERO_ATTACK_TIER_THRESHOLDS, tierOf } from '../heroAttack/tiers';
import { DEV_HERO_ATTACK_CHOICES, HERO_ATTACK_STYLES } from '../heroBlast/heroAttackStyle';
import {
  HERO_INK_DEFAULTS, HERO_INK_RANGES, INK_STROKE_REL, beadAt, beadPath, blowDir, clampHeroInkValue, heroInkConfigJson,
  inkCameraAt, inkCues, inkLook, inkPlan, inkStrokes, sanitizeHeroInkConfig, strokePoint,
  type HeroInkConfig, type HeroInkNumKey,
} from './heroInkConfig';
import { HeroInkScene, MAX_INK_SPRITES, type HeroInkTextures } from './heroInkScene';
import { playHeroInk, type HeroInkOptions } from './heroInk';
import { SPEC } from '../HeroInkTuner';
import { formationOf, leadInOf } from '../heroAttack/formationFixtures';

const W = Texture.WHITE;
const TEX: HeroInkTextures = {
  glow: W, spark: W, streak: W, ring: W, beam: W, ribbonSoft: W, ribbonBody: W, sigil: W, star: W,
  brushInk: W, brushInk2: W, brushCut: W, cutGlow: W, brushGlow: W, inkDrop: W, inkBloom: W, inkBloom2: W, inkDisc: W, inkSmoke: W,
  sliverA: W, sliverB: W, sliverC: W, sliverD: W, thinRing: W,
};
const C = HERO_INK_DEFAULTS;
const plan = (total: number, o: { knockout?: boolean; reduced?: boolean } = {}) => inkPlan({ total, distance: 1600, leadIn: leadInOf([total], o.reduced), ...o }, C);
const A = { x: 200, y: 850 }, D = { x: 1500, y: 180 };
const R = 80;
const COLORS = { ink: 0x08050d, violet: 0x8f6bff, light: 0xd9ccff, cut: 0xffffff, side: 0xb89cff };
const LOOK = { bleed: 0.55, beadPx: 22, gatherDrops: 14, inkFadeMs: 450, sliverSpeed: 620 };

describe('the tiers: the shared four onto a Rare\'s two looks', () => {
  it('uses the shared thresholds, and maps shared Tiers 1-2 to Look 1, Tiers 3-4 to Look 2', () => {
    expect({ tier2At: C.tier2At, tier3At: C.tier3At, tier4At: C.tier4At }).toEqual(HERO_ATTACK_TIER_THRESHOLDS);
    for (let d = 0; d <= 60; d++) {
      const p = plan(d);
      expect(p.tier, `dmg ${d}`).toBe(tierOf(d));
      expect(p.look, `dmg ${d}`).toBe(tierOf(d) >= 3 ? 'flood' : 'cross');
    }
    expect([1, 2, 3, 4].map((t) => inkLook(t as 1 | 2 | 3 | 4))).toEqual(['cross', 'cross', 'flood', 'flood']);
  });

  it('a knockout plays Look 2 whatever the number', () => {
    const p = plan(3, { knockout: true });
    expect(p.tier).toBe(4);
    expect(p.look).toBe('flood');
  });
});

describe('the tuner values', () => {
  it('every shipped default sits inside its slider range, and colours are #rrggbb', () => {
    for (const [k, [min, max, step]] of Object.entries(HERO_INK_RANGES)) {
      const v = C[k as HeroInkNumKey];
      expect(v, k).toBeGreaterThanOrEqual(min);
      expect(v, k).toBeLessThanOrEqual(max);
      expect(step, k).toBeGreaterThan(0);
    }
    for (const k of ['colorInk', 'colorViolet', 'colorLight', 'colorCut', 'colorPlayer', 'colorFoe'] as const) expect(C[k]).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('clamps numbers into range; junk falls back; colours must be #rrggbb; unknown keys drop', () => {
    expect(clampHeroInkValue('slivers', 99)).toBe(28);
    expect(clampHeroInkValue('beadPx', -3)).toBe(6);
    expect(clampHeroInkValue('beadPx', 'abc')).toBe(C.beadPx);
    expect(clampHeroInkValue('colorViolet', '#ABCDEF')).toBe('#abcdef');
    expect(clampHeroInkValue('colorViolet', 'violet')).toBe(C.colorViolet);
    expect(clampHeroInkValue('nope' as keyof HeroInkConfig, 1)).toBeUndefined();
    const s = sanitizeHeroInkConfig({ crossDrops: 400, bogus: 1 });
    expect(s.crossDrops).toBe(24);
    expect('bogus' in s).toBe(false);
  });

  it('every config key has a control; Copy JSON drops the preview keys; the buttons sit on top; the style row offers ink', () => {
    const keys = new Set(SPEC.controls.map((c) => c.key));
    for (const k of Object.keys(C)) expect(keys.has(k as never), k).toBe(true);
    const json = JSON.parse(heroInkConfigJson(C)) as Record<string, unknown>;
    expect(json.previewDamage).toBeUndefined();
    expect(json.floodSettleMs).toBe(C.floodSettleMs);
    expect(SPEC.buttonsOnTop).toBe(true);
    expect(SPEC.controls.find((c) => c.key === 'attackStyle')?.options).toContain('ink');
    expect(DEV_HERO_ATTACK_CHOICES).toContain('ink');
    expect(HERO_ATTACK_STYLES).toContain('ink');
    expect((SPEC.actions ?? []).map((a) => a.label).filter((l) => /speed|reduced/i.test(l))).toEqual([]);
  });

  it('player text in the tuner has no em dashes', () => {
    for (const c of SPEC.controls) expect(`${c.label} ${c.hint ?? ''}`, c.key).not.toMatch(/—|--/);
  });
});

describe('the plan', () => {
  it('LOOK 1: two strokes; the first is a tick, the second IS the impact; no flood, no cut; short (a Rare)', () => {
    const p = plan(3);
    expect(p.look).toBe('cross');
    expect(p.strokes).toHaveLength(2);
    expect(p.hits).toEqual([p.strokes[0]!.end]);
    expect(p.impactAt).toBe(p.strokes[1]!.end);
    expect(p.floodAt).toBe(Infinity);
    expect(p.cutAt).toBe(Infinity);
    expect(p.strokes[1]!.at).toBeGreaterThan(p.strokes[0]!.at);
    expect(p.strokes[0]!.at).toBe(p.beadAt + p.beadMs); // the bead lands and becomes the brush
    expect(p.endAt - p.chargeAt).toBeLessThanOrEqual(1800);
    const kinds = inkCues(p).map((q) => q.kind);
    expect(kinds.filter((k) => k === 'impact')).toHaveLength(1);
    expect(kinds.filter((k) => k === 'hit')).toHaveLength(1);
    expect(kinds).not.toContain('flood');
    expect(kinds).not.toContain('cut');
  });

  it('LOOK 2: both strokes are ticks; the flood, the soak, the cut, then THE impact on the shatter', () => {
    const p = plan(14);
    expect(p.look).toBe('flood');
    expect(p.hits).toEqual(p.strokes.map((s) => s.end));
    expect(p.floodAt).toBeGreaterThanOrEqual(p.strokes[1]!.end);
    expect(p.soakAt).toBeGreaterThan(p.floodAt);
    expect(p.cutAt).toBeGreaterThanOrEqual(p.soakAt);
    expect(p.impactAt).toBeGreaterThanOrEqual(p.cutAt + C.cutMs);
    expect(p.endAt - p.chargeAt).toBeLessThanOrEqual(2600);
    const q = inkCues(p);
    const kinds = q.map((x) => x.kind);
    expect(kinds.filter((k) => k === 'hit')).toHaveLength(2);
    expect(kinds.indexOf('flood')).toBeGreaterThan(kinds.lastIndexOf('hit'));
    expect(kinds.indexOf('cut')).toBeGreaterThan(kinds.indexOf('flood'));
    expect(kinds.indexOf('impact')).toBeGreaterThan(kinds.indexOf('cut'));
    for (let i = 1; i < q.length; i++) expect(q[i]!.at).toBeGreaterThanOrEqual(q[i - 1]!.at);
  });

  it('reduced motion: no ink at all; the blow lands at the end of the formation', () => {
    const p = plan(14, { reduced: true });
    expect(p.reduced).toBe(true);
    expect(p.impactAt).toBe(leadInOf([14], true));
    expect(inkStrokes(p, A, D, R)).toEqual({ strokes: [], cut: null });
    expect(inkCues(p).map((q) => q.kind)).toEqual(['impact', 'end']);
  });

  it('is deterministic', () => {
    expect(plan(14)).toEqual(plan(14));
    expect(inkStrokes(plan(14), A, D, R)).toEqual(inkStrokes(plan(14), A, D, R));
  });
});

describe('the geometry', () => {
  it('the strokes cross over the struck portrait, each several radii long; Look 2 adds a white cut, Look 1 none', () => {
    const g = inkStrokes(plan(40), A, D, R);
    expect(g.strokes).toHaveLength(2);
    for (const s of g.strokes) {
      expect(Math.hypot(strokePoint(s, 0.5).x - D.x, strokePoint(s, 0.5).y - D.y)).toBeLessThanOrEqual(0.4 * R);
      expect(s.len).toBeGreaterThan(2.5 * R);
    }
    expect(g.cut).not.toBeNull();
    expect(g.cut!.width).toBeLessThan(g.strokes[0]!.width);
    expect(inkStrokes(plan(3), A, D, R).cut).toBeNull();
    // An X: the two strokes are well apart in angle.
    const da = Math.abs(Math.atan2(Math.sin(g.strokes[0]!.ang - g.strokes[1]!.ang), Math.cos(g.strokes[0]!.ang - g.strokes[1]!.ang)));
    expect(da).toBeGreaterThan(0.9);
  });

  it('the two sides are mirror images: the strokes are laid relative to the blow', () => {
    const mine = inkStrokes(plan(14), A, D, R).strokes;
    const theirs = inkStrokes(plan(14), D, A, R).strokes;
    const u = blowDir(A, D), v = blowDir(D, A);
    for (let i = 0; i < 2; i++) {
      expect(mine[i]!.ang - Math.atan2(u.y, u.x)).toBeCloseTo(INK_STROKE_REL[i]!, 6);
      expect(theirs[i]!.ang - Math.atan2(v.y, v.x)).toBeCloseTo(INK_STROKE_REL[i]!, 6);
    }
  });

  it('the bead leaves the striker\'s rim, lands where the first brush presses down, and never arcs above the ceiling', () => {
    const g = inkStrokes(plan(3), A, D, R).strokes[0]!;
    const land = strokePoint(g, 0);
    const bp = beadPath(A, R, land, C.beadBow, 30);
    expect(Math.hypot(bp.a.x - A.x, bp.a.y - A.y)).toBeLessThanOrEqual(R);
    expect(beadAt(bp, 1)).toEqual({ x: land.x, y: land.y });
    for (let e = 0; e <= 1; e += 0.05) expect(beadAt(bp, e).y).toBeGreaterThanOrEqual(30 - 1);
  });

  it('the camera pushes in through the gather, pushes further while the ink soaks, and settles after the impact', () => {
    const p = plan(14);
    expect(inkCameraAt(p, C, p.chargeAt - 10).zoom).toBe(1);
    const atBead = inkCameraAt(p, C, p.beadAt).zoom;
    expect(atBead).toBeGreaterThan(1);
    expect(inkCameraAt(p, C, p.cutAt).zoom).toBeGreaterThan(atBead);
    expect(inkCameraAt(p, C, p.impactAt + 3000).zoom).toBeCloseTo(1, 3);
  });
});

function manualFrames(): { frames: HeroInkOptions['frames']; tick: (ms: number, step?: number) => void; hooked: () => number } {
  const fns: ((dt: number) => void)[] = [];
  return {
    frames: (fn) => { fns.push(fn); return () => { const i = fns.indexOf(fn); if (i >= 0) fns.splice(i, 1); }; },
    tick: (ms, step = 16) => { for (let t = 0; t < ms; t += step) [...fns].forEach((f) => f(step)); },
    hooked: () => fns.length,
  };
}

function run(over: Partial<HeroInkOptions> = {}) {
  const f = manualFrames();
  const root = new Container();
  const onImpact = vi.fn();
  const onDone = vi.fn();
  const host = document.createElement('div');
  const camera = document.createElement('div');
  const attackerEl = document.createElement('div');
  const defenderEl = document.createElement('div');
  attackerEl.style.transform = 'translate(1px, 2px)';
  document.body.append(host, camera);
  const h = playHeroInk({
    formation: formationOf([3, 2, 4], 9), total: 9, side: 'player', attacker: { x: 100, y: 800 }, defender: { x: 1400, y: 150 }, defenderRadius: R,
    reduced: false, cfg: C, onImpact, onDone, frames: f.frames, textures: TEX, sound: false, safety: false,
    mount: (c) => { root.addChild(c); return () => root.removeChild(c); }, host, camera, attackerEl, defenderEl, ...over,
  });
  return { h, f, root, onImpact, onDone, host, camera, attackerEl, defenderEl };
}

describe('the runner (the shared clock)', () => {
  afterEach(() => { document.body.innerHTML = ''; });

  it('LOOK 2: the blow lands EXACTLY ONCE, on the shatter, never on a stroke or the cut; everything is put back', () => {
    const { h, f, root, onImpact, onDone, host, camera, attackerEl, defenderEl } = run({ total: 14, formation: formationOf([14], 14) });
    expect(h.plan.look).toBe('flood');
    expect(host.querySelector('.hblast.hink')).not.toBeNull();
    f.tick(h.plan.beadAt - 40, 4);
    expect(h.scene!.gathering).toBe(true);
    f.tick(80, 4);
    expect(h.scene!.beadFlying).toBe(true);
    f.tick(h.plan.hits[1]! + 8 - h.elapsed(), 4);
    expect(onImpact).not.toHaveBeenCalled();
    expect(h.scene!.liveStrokes).toBe(2);
    expect(h.scene!.strokeProgress(0)).toBe(1);
    f.tick(h.plan.soakAt + 10 - h.elapsed(), 4);
    expect(h.scene!.flooded).toBe(true);
    f.tick(h.plan.cutAt + 40 - h.elapsed(), 4);
    expect(h.scene!.strokeProgress(2)).toBeGreaterThan(0);
    expect(onImpact).not.toHaveBeenCalled();
    f.tick(h.plan.impactAt - h.elapsed() - 6, 2);
    expect(onImpact).not.toHaveBeenCalled();
    f.tick(12, 2);
    expect(onImpact).toHaveBeenCalledTimes(1);
    expect(h.scene!.flooded).toBe(false); // shattered
    expect(h.scene!.liveFx).toBeGreaterThan(C.slivers);
    expect(camera.style.transform).toContain('scale(');
    expect(defenderEl.style.transform).toContain('translate(');
    expect(host.querySelector('.hblast-hit')!.textContent).toBe('-14');
    f.tick(h.plan.endAt - h.elapsed() + 32, 8);
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onImpact).toHaveBeenCalledTimes(1);
    expect(host.querySelector('.hblast')).toBeNull();
    expect(camera.style.transform).toBe('');
    expect(attackerEl.style.transform).toBe('translate(1px, 2px)');
    expect(defenderEl.style.transform).toBe('');
    f.tick(4000, 16);
    expect(f.hooked()).toBe(0);
    expect(root.children).toHaveLength(0);
  });

  it('LOOK 1: the second stroke lands the blow; no flood, no cut; the ink lingers then drains', () => {
    const { h, f, onImpact } = run({ total: 3, formation: formationOf([3], 3) });
    expect(h.plan.look).toBe('cross');
    expect(h.cut).toBeNull();
    f.tick(h.plan.hits[0]! + 8, 4);
    expect(onImpact).not.toHaveBeenCalled();
    f.tick(h.plan.impactAt - h.elapsed() + 8, 4);
    expect(onImpact).toHaveBeenCalledTimes(1);
    expect(h.scene!.flooded).toBe(false);
    expect(h.scene!.strokeProgress(2)).toBe(-1);
    expect(h.scene!.liveStrokes).toBe(2); // the X sits on the face a moment
    f.tick(h.plan.endAt + 3000, 16);
    expect(onImpact).toHaveBeenCalledTimes(1);
    expect(f.hooked()).toBe(0);
  });

  it('works in both directions at every tier, within the sprite cap, the ink centred on the struck portrait', () => {
    for (const side of ['player', 'opp'] as const) {
      for (const total of [3, 8, 12, 40]) {
        const a = side === 'player' ? { x: 100, y: 800 } : { x: 1400, y: 150 };
        const d = side === 'player' ? { x: 1400, y: 150 } : { x: 100, y: 800 };
        const { h, f, onImpact } = run({ side, attacker: a, defender: d, total, formation: formationOf([total], total) });
        let peak = 0;
        for (let t = 0; t < h.plan.impactAt + 600; t += 16) { f.tick(16, 16); peak = Math.max(peak, h.scene!.liveSprites); }
        expect(onImpact, `${side} ${total}`).toHaveBeenCalledTimes(1);
        expect(peak).toBeLessThanOrEqual(MAX_INK_SPRITES);
        for (const s of h.strokes) expect(Math.hypot(strokePoint(s, 0.5).x - d.x, strokePoint(s, 0.5).y - d.y)).toBeLessThanOrEqual(R * 0.4);
        expect(Math.hypot(h.bead!.b.x - strokePoint(h.strokes[0]!, 0).x, h.bead!.b.y - strokePoint(h.strokes[0]!, 0).y)).toBeLessThan(1);
        h.cancel();
      }
    }
  });

  it('a knockout plays Look 2 even on a small blow', () => {
    const { h } = run({ total: 2, knockout: true, formation: formationOf([2], 2) });
    expect(h.plan.look).toBe('flood');
    expect(h.cut).not.toBeNull();
    h.cancel();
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
    const b = run({ total: 40, formation: formationOf([40], 40) }); // a bare camera (no canvas inside): mirrored
    b.f.tick(b.h.plan.beadAt + 20, 4);
    expect(b.h.mirrorsCamera).toBe(true);
    b.h.cancel();
  });

  it('finish() lands once and restores; cancel() never lands and restores; a replay plays the same', () => {
    const a = run({ total: 40, formation: formationOf([40], 40) });
    a.f.tick(a.h.plan.floodAt + 100, 16);
    a.h.finish();
    expect(a.onImpact).toHaveBeenCalledTimes(1);
    a.h.finish();
    expect(a.onImpact).toHaveBeenCalledTimes(1);
    expect(a.camera.style.transform).toBe('');
    expect(a.defenderEl.style.transform).toBe('');
    expect(a.attackerEl.style.transform).toBe('translate(1px, 2px)');
    expect(a.f.hooked()).toBe(0);
    expect(a.root.children).toHaveLength(0);
    const b = run({ total: 40, formation: formationOf([40], 40) });
    b.f.tick(b.h.plan.cutAt + 30, 16);
    b.h.cancel();
    expect(b.onImpact).not.toHaveBeenCalled();
    expect(b.f.hooked()).toBe(0);
    expect(b.root.children).toHaveLength(0);
    expect(b.camera.style.transform).toBe('');
    expect(b.defenderEl.style.transform).toBe('');
    expect(b.attackerEl.style.transform).toBe('translate(1px, 2px)');
    const x = run({ total: 40, formation: formationOf([40], 40) });
    const y = run({ total: 40, formation: formationOf([40], 40) });
    expect(x.h.plan).toEqual(y.h.plan);
    expect(x.h.strokes).toEqual(y.h.strokes);
    x.f.tick(x.h.plan.impactAt + 60, 8); y.f.tick(y.h.plan.impactAt + 60, 8);
    expect(x.h.scene!.liveSprites).toBe(y.h.scene!.liveSprites);
    x.h.cancel(); y.h.cancel();
  });

  it('reduced motion: no scene, no camera, no portrait moves; the blow still lands once', () => {
    const { h, f, onImpact, camera, defenderEl, attackerEl } = run({ reduced: true, total: 40, formation: formationOf([40], 40) });
    expect(h.scene).toBeNull();
    expect(h.bead).toBeNull();
    expect(h.strokes).toEqual([]);
    for (let t = 0; t < h.plan.endAt + 100; t += 16) {
      f.tick(16, 16);
      expect(camera.style.transform).toBe('');
      expect(defenderEl.style.transform).toBe('');
      expect(attackerEl.style.transform).toBe('translate(1px, 2px)');
    }
    expect(onImpact).toHaveBeenCalledTimes(1);
  });

  it('with no 2D canvas (textures null) it still plays and lands once', () => {
    const { h, f, onImpact } = run({ textures: null, total: 40, formation: formationOf([40], 40) });
    expect(h.scene).toBeNull();
    f.tick(h.plan.endAt + 100, 16);
    expect(onImpact).toHaveBeenCalledTimes(1);
  });
});

describe('the scene (headless Pixi)', () => {
  it('pools, stays under the cap, drains, and destroy leaves nothing', () => {
    const scene = new HeroInkScene(TEX, COLORS, LOOK, 1, 7);
    const p = plan(40);
    const g = inkStrokes(p, A, D, R);
    scene.startGather(A, R, 300);
    for (let i = 0; i < 18; i++) scene.update(16);
    scene.launchBead(beadPath(A, R, strokePoint(g.strokes[0]!, 0), 0.08), 200);
    for (let i = 0; i < 13; i++) scene.update(16);
    scene.stroke(0, g.strokes[0]!, 150, 800, 450);
    for (let i = 0; i < 10; i++) scene.update(16);
    scene.stroke(1, g.strokes[1]!, 150, 640, 450);
    for (let i = 0; i < 10; i++) scene.update(16);
    scene.strike(g.strokes[1]!, D, R, { drops: 24, big: false, flash: 1 });
    scene.startFlood(D, R, g.strokes, 20, 470);
    for (let i = 0; i < 34; i++) scene.update(16);
    expect(scene.flooded).toBe(true);
    scene.stroke(2, g.cut!, 120, 200, 320);
    for (let i = 0; i < 9; i++) scene.update(16);
    scene.shatter(D, R, g.cut, { slivers: 28, smoke: 20, flash: 1 });
    expect(scene.liveSprites).toBeLessThanOrEqual(MAX_INK_SPRITES);
    expect(scene.flooded).toBe(false);
    let alive = true;
    for (let i = 0; i < 400 && alive; i++) alive = scene.update(16);
    expect(alive).toBe(false);
    expect(scene.liveSprites).toBe(0);
    expect(scene.liveStrokes).toBe(0);
    const pooled = scene.pooledSprites;
    scene.startFlood(D, R, g.strokes, 20, 470);
    expect(scene.pooledSprites).toBe(pooled); // reused, not grown
    scene.destroy();
    expect(scene.root.destroyed).toBe(true);
  });

  it('a stroke is REVEALED along its path (the mesh ends at the brush, never stretched past it)', () => {
    const scene = new HeroInkScene(TEX, COLORS, LOOK, 1, 7);
    const g = inkStrokes(plan(3), A, D, R).strokes[0]!;
    scene.stroke(0, g, 160, 900, 450);
    scene.update(40);
    const pr = scene.strokeProgress(0);
    expect(pr).toBeGreaterThan(0);
    expect(pr).toBeLessThan(1);
    const mesh = scene.root.children[0]!.children.find((c) => c.visible && (c as unknown as { blendMode: string }).blendMode === 'normal') as unknown as { vertices: Float32Array };
    const v = mesh.vertices;
    const n = v.length / 4;
    const lead = { x: (v[(n - 1) * 4]! + v[(n - 1) * 4 + 2]!) / 2, y: (v[(n - 1) * 4 + 1]! + v[(n - 1) * 4 + 3]!) / 2 };
    const at = strokePoint(g, pr);
    expect(Math.hypot(lead.x - at.x, lead.y - at.y)).toBeLessThan(0.5);
    scene.update(400);
    expect(scene.strokeProgress(0)).toBe(1);
    scene.destroy();
  });
});
