// @vitest-environment jsdom
/**
 * EVENT HORIZON (style `horizon`, a Legendary; the attack_horizon cosmetic): a tiny black hole opens over the struck hero
 * and BENDS LIGHT round it. Covered here: the tier mapping SHARED with every attack; the tier ladder (a pinpoint and a
 * few streaks; a longer hold and the portrait stretch; the disc of light; the whole view, the dark beat); the tuner
 * defaults + clamping; the pure plan (the impact beat, reduced motion, determinism, the caps); the pure light bending
 * (the lens images, the bent streak paths); the camera; the runner on the shared clock (the consequence lands exactly
 * ONCE, on the blow-out; both directions; slow motion; finish / cancel; every portrait transform restored; no orbs, no
 * striker drag); and the headless scene (pooled, bounded, drains, destroy leaves nothing).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Container, MeshSimple, Texture } from 'pixi.js';
import { HERO_ATTACK_TIER_THRESHOLDS, tierOf as sharedTierOf } from '../heroAttack/tiers';
import { DEV_HERO_ATTACK_CHOICES, HERO_ATTACK_STYLES } from '../heroBlast/heroAttackStyle';
import {
  BEND_SAMPLES, HORIZON_CAPS, HERO_HORIZON_DEFAULTS, HERO_HORIZON_RANGES, bendPath, clampHeroHorizonValue, darkAmount, heroHorizonConfigJson,
  holeAmount, horizonCameraAt, horizonCameraFocus, horizonCues, horizonHole, horizonPlan, lensAmount, lensImages, pullAmount,
  sanitizeHeroHorizonConfig, type HeroHorizonConfig, type HeroHorizonNumKey,
} from './heroHorizonConfig';
import { HeroHorizonScene, MAX_HORIZON_RAYS, MAX_HORIZON_RINGS, MAX_HORIZON_SPRITES, type HeroHorizonTextures } from './heroHorizonScene';
import { horizonSeed, playHeroHorizon, stretchTransform, type HeroHorizonOptions } from './heroHorizon';
import { SPEC } from '../HeroHorizonTuner';
import { formationOf, leadInOf } from '../heroAttack/formationFixtures';

const W = Texture.WHITE;
const TEX: HeroHorizonTextures = {
  glow: W, spark: W, streak: W, ring: W, beam: W, ribbonSoft: W, ribbonBody: W, sigil: W, star: W,
  hole: W, photon: W, arc: W, discRing: W, discFront: W, halo: W, shade: W,
};
const C = HERO_HORIZON_DEFAULTS;
const plan = (values: number[], total: number, reduced = false, seed = 7) => horizonPlan({ total, distance: 1600, reduced, seed, leadIn: leadInOf(values, reduced) }, C);
const A = { x: 200, y: 850 }, D = { x: 1500, y: 180 };
const P1 = plan([2, 1], 3), P2 = plan([3, 3, 2], 8), P3 = plan([3, 3, 3, 3, 2], 14), P4 = plan([6, 6, 6, 6, 6, 5, 5], 40);

describe('the damage tiers (shared with every attack)', () => {
  it('steps up on exactly the shared blows: Tier 1: 1-5, Tier 2: 6-11, Tier 3: 12-19, Tier 4: 20+; a knockout is Tier 4', () => {
    expect({ tier2At: C.tier2At, tier3At: C.tier3At, tier4At: C.tier4At }).toEqual(HERO_ATTACK_TIER_THRESHOLDS);
    for (let d = 0; d <= 60; d++) expect(plan([d], d).tier, `dmg ${d}`).toBe(sharedTierOf(d));
    expect(horizonPlan({ total: 2, distance: 1600, knockout: true }, C).tier).toBe(4);
  });

  it('the ladder: a pinpoint and a few streaks; a longer hold and a stretch; the disc; the whole view and the dark beat', () => {
    const ps = [P1, P2, P3, P4];
    expect(ps.map((p) => p.disc)).toEqual([false, false, true, true]);
    expect(ps.map((p) => p.blackout)).toEqual([false, false, false, true]);
    expect(ps.map((p) => p.stretch > 0)).toEqual([false, true, true, true]);
    expect(ps.map((p) => p.sparks > 0)).toEqual([false, false, true, true]);
    expect(P4.rays.filter((r) => r.edge).length).toBeGreaterThan(10);
    expect([P1, P2, P3].every((p) => p.rays.every((r) => !r.edge))).toBe(true);
    for (let i = 1; i < 4; i++) {
      const a = ps[i - 1]!, b = ps[i]!;
      expect(b.collapseAt - b.openAt, `hold ${i}`).toBeGreaterThan(a.collapseAt - a.openAt);
      expect(b.hole, `hole ${i}`).toBeGreaterThan(a.hole);
      expect(b.shakePx).toBeGreaterThan(a.shakePx);
      expect(b.zoom).toBeGreaterThan(a.zoom);
      expect(b.burst).toBeGreaterThan(a.burst);
      expect(b.stars).toBeGreaterThan(a.stars);
      expect(b.rays.length).toBeGreaterThan(a.rays.length);
    }
    // Tier 1 has a few streaks; it is still a pinpoint.
    expect(P1.rays.length).toBeGreaterThanOrEqual(3);
    expect(P1.hole).toBeLessThanOrEqual(0.12);
  });
});

describe('the tuner values', () => {
  it('every shipped default sits inside its slider range, and colours are #rrggbb', () => {
    for (const [k, [min, max, step]] of Object.entries(HERO_HORIZON_RANGES)) {
      const v = C[k as HeroHorizonNumKey];
      expect(v, k).toBeGreaterThanOrEqual(min);
      expect(v, k).toBeLessThanOrEqual(max);
      expect(step, k).toBeGreaterThan(0);
    }
    for (const k of ['colorLight', 'colorRing', 'colorDisc', 'colorPlayer', 'colorFoe', 'colorShadow'] as const) expect(C[k]).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('clamps numbers into range; junk falls back to the default; colours must be #rrggbb; unknown keys drop', () => {
    expect(clampHeroHorizonValue('t4Rays', 99)).toBe(24);
    expect(clampHeroHorizonValue('t1HoldMs', 0)).toBe(200);
    expect(clampHeroHorizonValue('rayCapture', Number.NaN)).toBe(C.rayCapture);
    expect(clampHeroHorizonValue('rayCapture', 'abc')).toBe(C.rayCapture);
    expect(clampHeroHorizonValue('rayCapture', '3')).toBe(3);
    expect(clampHeroHorizonValue('colorRing', '#ABCDEF')).toBe('#abcdef');
    expect(clampHeroHorizonValue('colorPlayer', 'purple')).toBe(C.colorPlayer);
    expect(clampHeroHorizonValue('sfxOpenClip', '  fx/x  ')).toBe('fx/x');
    expect(clampHeroHorizonValue('nope' as keyof HeroHorizonConfig, 1)).toBeUndefined();
    expect(clampHeroHorizonValue('toString' as keyof HeroHorizonConfig, 1)).toBeUndefined();
    const s = sanitizeHeroHorizonConfig({ t4Stars: 400, colorRing: 'x', bogus: 3 });
    expect(s.t4Stars).toBe(80);
    expect(s.colorRing).toBe(C.colorRing);
    expect('bogus' in s).toBe(false);
    expect(sanitizeHeroHorizonConfig('junk')).toEqual(C);
  });

  it('every config key has a tuner control; Copy JSON leaves the preview-only keys out; the style row offers the Horizon', () => {
    const keys = new Set(SPEC.controls.map((c) => c.key));
    for (const k of Object.keys(C)) expect(keys.has(k as never), k).toBe(true);
    const json = JSON.parse(heroHorizonConfigJson(C)) as Record<string, unknown>;
    expect(json.previewDamage).toBeUndefined();
    expect(json.previewParts).toBeUndefined();
    expect(json.t3Disc).toBe(1);
    expect(HERO_ATTACK_STYLES).toContain('horizon');
    expect(SPEC.controls.find((c) => c.key === 'attackStyle')?.options).toContain('horizon');
    expect(DEV_HERO_ATTACK_CHOICES).toContain('horizon');
    const labels = SPEC.actions?.map((a) => a.label) ?? [];
    for (const l of ['▶ Tier 1 (3)', '▶ Tier 2 (8)', '▶ Tier 3 (12)', '▶ Tier 4 (40)', '▶ Foe tier 4 (40)']) expect(labels).toContain(l);
    // Player-facing text rules: no em dash, no "--".
    for (const c of SPEC.controls) expect(`${c.label} ${c.hint ?? ''}`, c.key).not.toMatch(/—|--/);
    for (const a of SPEC.actions ?? []) expect(`${a.label} ${a.hint ?? ''}`).not.toMatch(/—|--/);
  });
});

describe('the plan', () => {
  it('the beats run in order: charge, open, the hold (lens rings, streaks), collapse, (dark), the ONE impact, end', () => {
    for (const p of [P1, P2, P3, P4]) {
      expect(p.chargeAt).toBeLessThan(p.openAt);
      expect(p.openAt).toBeLessThan(p.collapseAt);
      expect(p.collapseAt).toBeLessThan(p.collapseEnd);
      expect(p.collapseEnd).toBeLessThanOrEqual(p.impactAt);
      expect(p.impactAt).toBeLessThan(p.endAt);
      for (const at of p.rings) { expect(at).toBeGreaterThanOrEqual(p.openAt); expect(at).toBeLessThan(p.collapseAt); }
      for (const r of p.rays) { expect(r.at).toBeGreaterThanOrEqual(p.openAt); expect(r.at).toBeLessThan(p.collapseEnd); }
      const cues = horizonCues(p);
      expect(cues.filter((q) => q.kind === 'impact')).toHaveLength(1);
      expect(cues.map((q) => q.at)).toEqual([...cues.map((q) => q.at)].sort((a, b) => a - b));
      expect(cues[cues.length - 1]!.kind).toBe('end');
    }
    expect(horizonCues(P4).some((q) => q.kind === 'dark')).toBe(true);
    expect(horizonCues(P3).some((q) => q.kind === 'dark')).toBe(false);
    expect(P4.impactAt - P4.collapseEnd).toBe(C.t4DarkMs);
    expect(P3.impactAt).toBe(P3.collapseEnd);
  });

  it('the shipped per-tier timeline after the formation: open, collapse, impact and end, ms', () => {
    const at = (p: typeof P1) => [p.openAt - p.chargeAt, p.collapseAt - p.chargeAt, p.impactAt - p.chargeAt, p.endAt - p.chargeAt];
    expect(at(P1)).toEqual([240, 700, 840, 1660]);
    expect(at(P2)).toEqual([280, 1040, 1200, 2113]);
    expect(at(P3)).toEqual([320, 1220, 1400, 2427]);
    expect(at(P4)).toEqual([360, 1420, 1920, 3080]);
  });

  it('the caps always hold, whatever the sliders say', () => {
    const wild = sanitizeHeroHorizonConfig({ t4Rays: 999, t4EdgeRays: 999, t4Stars: 999, t4Sparks: 999, t4Glitter: 999, t4LensRings: 999, t4Shake: 999, t4Zoom: 9 });
    const p = horizonPlan({ total: 40, distance: 1600 }, wild);
    expect(p.rays.filter((r) => !r.edge).length).toBeLessThanOrEqual(HORIZON_CAPS.rays);
    expect(p.rays.filter((r) => r.edge).length).toBeLessThanOrEqual(HORIZON_CAPS.edgeRays);
    expect(p.stars).toBeLessThanOrEqual(HORIZON_CAPS.stars);
    expect(p.sparks).toBeLessThanOrEqual(HORIZON_CAPS.sparks);
    expect(p.glitter).toBeLessThanOrEqual(HORIZON_CAPS.glitter);
    expect(p.rings.length).toBeLessThanOrEqual(HORIZON_CAPS.lensRings);
    expect(p.shakePx).toBeLessThanOrEqual(HORIZON_CAPS.shakePx);
    expect(p.zoom).toBeLessThanOrEqual(HORIZON_CAPS.zoom);
  });

  it('reduced motion: no streaks, stars, shake, zoom or dim; the blow still lands once at the formation end', () => {
    const r = plan([6, 6, 6, 6, 6, 5, 5], 40, true);
    expect(r.reduced).toBe(true);
    expect(r.rays).toEqual([]);
    expect([r.stars, r.shakePx, r.zoom, r.dim, r.sparks, r.glitter]).toEqual([0, 0, 0, 0, 0, 0]);
    expect(r.impactAt).toBe(leadInOf([6, 6, 6, 6, 6, 5, 5], true));
    expect(horizonCues(r).map((q) => q.kind)).toEqual(['impact', 'end']);
    expect(horizonCameraAt(r, C, r.impactAt)).toEqual({ zoom: 1, x: 0, y: 0 });
  });

  it('is deterministic: the same fight plans the same beats and bends the same light; another seed scatters differently', () => {
    expect(plan([6, 6, 6, 6, 6, 5, 5], 40)).toEqual(P4);
    expect(plan([6, 6, 6, 6, 6, 5, 5], 40, false, 99).rays).not.toEqual(P4.rays);
    expect(horizonSeed(40, 1300, 'player')).toBe(horizonSeed(40, 1300, 'player'));
    expect(horizonSeed(40, 1300, 'player')).not.toBe(horizonSeed(40, 1300, 'opp'));
    expect(horizonSeed(40, 1300, 'player', 5)).not.toBe(horizonSeed(40, 1300, 'player', 6));
  });

  it('the curves: the hole opens, holds, snaps to a dot; the lens rises and falls; the stretch only from Tier 2; the dark only in Tier 4', () => {
    expect(holeAmount(P2, P2.openAt - 1, C.openMs)).toBe(0);
    expect(holeAmount(P2, P2.openAt + C.openMs, C.openMs)).toBeGreaterThan(0.9);
    expect(holeAmount(P2, P2.collapseEnd - 1, C.openMs)).toBeLessThan(0.25);
    expect(holeAmount(P2, P2.impactAt + 1, C.openMs)).toBe(0);
    expect(lensAmount(P2, (P2.openAt + P2.collapseAt) / 2, C.openMs)).toBeGreaterThan(0.9);
    expect(lensAmount(P2, P2.impactAt, C.openMs)).toBe(0);
    for (let t = 0; t < P1.endAt; t += 20) expect(pullAmount(P1, t)).toBe(0);
    expect(pullAmount(P2, P2.collapseEnd - 1)).toBeCloseTo(1, 1);
    expect(pullAmount(P2, P2.impactAt)).toBe(0);
    for (let t = 0; t < P3.endAt; t += 20) expect(darkAmount(P3, t)).toBe(0);
    expect(darkAmount(P4, (P4.collapseEnd + P4.impactAt) / 2)).toBeGreaterThan(0.95);
    expect(darkAmount(P4, P4.impactAt + 400)).toBe(0);
  });

  it('the hole opens over the struck hero, offset toward the striker (inside its portrait)', () => {
    const h = horizonHole(A, D, 100, C);
    const toA = Math.hypot(A.x - h.x, A.y - h.y), dA = Math.hypot(A.x - D.x, A.y - D.y);
    expect(Math.hypot(h.x - D.x, h.y - D.y)).toBeCloseTo(C.holeOffset * 100, 5);
    expect(toA).toBeLessThan(dA);
    expect(horizonHole(D, D, 100, C)).toEqual(D);
  });
});

describe('the light bending', () => {
  it('lensing: a star is pushed OUT past the Einstein ring and stretched along it; its second image sits inside, opposite', () => {
    const E = 50;
    for (const beta of [5, 20, 50, 120]) {
      const m = lensImages(beta, E);
      expect(m.r1).toBeGreaterThan(Math.max(beta, E) - 1e-6);
      expect(m.r2).toBeLessThan(E);
      expect(m.r1 * m.r2).toBeCloseTo(E * E, 3); // the point lens: r1 x r2 = thetaE^2
      expect(m.tan1).toBeGreaterThanOrEqual(1);
    }
    // closer to the hole = a longer arc
    expect(lensImages(5, E).tan1).toBeGreaterThan(lensImages(60, E).tan1);
    // no lens: where it is, round, and no second image
    const none = lensImages(30, 0);
    expect(none.r1).toBeCloseTo(30, 6);
    expect(none.r2).toBeCloseTo(0, 6);
    expect(none.tan1).toBeCloseTo(1, 6);
  });

  it('a streak well inside the capture falls in and ends ON the horizon; one just outside whips round; one far out is only bent', () => {
    const fall = bendPath(20, 0, 1.2, C.rayCapture);
    expect(fall.fell).toBeGreaterThan(0);
    const last = Math.hypot(fall.xs[BEND_SAMPLES - 1]!, fall.ys[BEND_SAMPLES - 1]!);
    expect(last).toBeCloseTo(1, 3);
    const turn = (b: number): number => {
      const p = bendPath(20, 0, b, C.rayCapture);
      expect(p.fell, `b ${b}`).toBe(-1);
      const n = BEND_SAMPLES - 1;
      const out = Math.atan2(p.ys[n]! - p.ys[n - 1]!, p.xs[n]! - p.xs[n - 1]!);
      const d = Math.abs(((out - Math.PI) + 3 * Math.PI) % (2 * Math.PI) - Math.PI); // deviation from heading -x
      return d;
    };
    const near = turn(C.rayCapture + 0.6), far = turn(C.rayCapture + 6);
    expect(near).toBeGreaterThan(1.2); // well over 60 degrees: it swings round the hole
    expect(far).toBeGreaterThan(0.15); // still visibly bent
    expect(near).toBeGreaterThan(far);
    // it never cuts through the hole
    const p = bendPath(20, 1, C.rayCapture + 0.6, C.rayCapture);
    for (let i = 0; i < BEND_SAMPLES; i++) expect(Math.hypot(p.xs[i]!, p.ys[i]!)).toBeGreaterThan(1);
  });
});

describe('the camera', () => {
  it('pushes in through the charge and the hold, punches on the blow-out, shakes along the blow; rests by the end', () => {
    for (const p of [P1, P4]) {
      const z = (t: number) => horizonCameraAt(p, C, t).zoom;
      expect(z(p.chargeAt)).toBeCloseTo(1, 5);
      expect(z(p.openAt)).toBeGreaterThan(1);
      expect(z(p.collapseAt)).toBeGreaterThan(z(p.openAt));
      expect(z(p.impactAt)).toBeGreaterThan(z(p.collapseAt - 1));
      expect(z(p.endAt)).toBeCloseTo(1, 2);
      const shake = horizonCameraAt(p, C, p.impactAt + 8, { x: 1, y: 0 });
      expect(Math.abs(shake.x)).toBeGreaterThan(0.5 * p.shakePx * 0.8);
    }
    expect(horizonCameraFocus(P2, P2.chargeAt, A, D)).toEqual(A);
    expect(horizonCameraFocus(P2, P2.openEnd + 1, A, D)).toEqual(D);
  });
});

/** A manual frame source: the test owns the clock. */
function manualFrames(): { frames: HeroHorizonOptions['frames']; tick: (ms: number, step?: number) => void; hooked: () => number } {
  const fns: ((dt: number) => void)[] = [];
  return {
    frames: (fn) => { fns.push(fn); return () => { const i = fns.indexOf(fn); if (i >= 0) fns.splice(i, 1); }; },
    tick: (ms, step = 16) => { for (let t = 0; t < ms; t += step) [...fns].forEach((f) => f(step)); },
    hooked: () => fns.length,
  };
}

function run(over: Partial<HeroHorizonOptions> = {}) {
  const f = manualFrames();
  const root = new Container();
  const onImpact = vi.fn();
  const onDone = vi.fn();
  const host = document.createElement('div');
  const camera = document.createElement('div');
  const attackerEl = document.createElement('div');
  const defenderEl = document.createElement('div');
  attackerEl.style.transform = 'translateX(3px)'; // a resting transform the attack must put back exactly
  document.body.append(host, camera);
  const h = playHeroHorizon({
    formation: formationOf([3, 2, 4], 9),
    total: 9, side: 'player', attacker: { x: 100, y: 800 }, defender: { x: 1400, y: 150 }, defenderRadius: 80,
    reduced: false, cfg: C, onImpact, onDone, frames: f.frames, textures: TEX, sound: false, safety: false,
    mount: (c) => { root.addChild(c); return () => root.removeChild(c); }, host, camera, attackerEl, defenderEl,
    ...over,
  });
  return { h, f, root, onImpact, onDone, host, camera, attackerEl, defenderEl };
}

describe('the runner (the shared clock)', () => {
  afterEach(() => { document.body.innerHTML = ''; });

  it('lands the blow EXACTLY ONCE, on the blow-out (never on the open or the collapse); ends clean; every transform restored', () => {
    const { h, f, root, onImpact, onDone, host, camera, attackerEl, defenderEl } = run({ total: 14, formation: formationOf([14], 14) });
    expect(host.querySelector('.hblast.hhorizon')).not.toBeNull();
    f.tick(h.plan.collapseAt + 8, 4);
    expect(onImpact).not.toHaveBeenCalled();
    expect(h.scene!.holeRadius).toBeGreaterThan(0);
    expect(h.scene!.ringRadius).toBeGreaterThan(h.scene!.holeRadius);
    expect(h.scene!.visibleStars).toBeGreaterThan(0);
    expect(defenderEl.style.transform).toContain('rotate('); // the tidal stretch
    f.tick(h.plan.impactAt - h.elapsed() - 12, 4);
    expect(onImpact).not.toHaveBeenCalled();
    f.tick(24, 4);
    expect(onImpact).toHaveBeenCalledTimes(1);
    expect(h.elapsed()).toBeGreaterThanOrEqual(h.plan.impactAt); // the clock never pauses on it
    expect(camera.style.transform).toContain('scale(');
    expect(defenderEl.style.transform).toContain('translate(');
    expect(host.querySelector<HTMLElement>('.hblast-hit')!.style.opacity).toBe('1');
    expect(host.querySelector('.hblast-hit')!.textContent).toBe('-14');
    f.tick(h.plan.endAt - h.plan.impactAt + 32, 8);
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onImpact).toHaveBeenCalledTimes(1);
    expect(host.querySelector('.hblast')).toBeNull();
    expect(camera.style.transform).toBe('');
    expect(attackerEl.style.transform).toBe('translateX(3px)');
    expect(defenderEl.style.transform).toBe('');
    f.tick(4000, 16); // the glitter drains, then the updater unhooks and the layer unmounts
    expect(f.hooked()).toBe(0);
    expect(root.children).toHaveLength(0);
  });

  it('pushed apart from the Void: the striker only swells (never translated toward anything); the struck portrait is never dragged far', () => {
    for (const total of [3, 8, 14, 40]) {
      const { h, f, attackerEl, defenderEl } = run({ total, formation: formationOf([total], total) });
      let maxSlide = 0;
      for (let t = 0; t < h.plan.endAt; t += 16) {
        f.tick(16, 16);
        expect(attackerEl.style.transform, `${total} at ${t}`).not.toMatch(/translate\(/);
        const m = /^translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(defenderEl.style.transform);
        if (m && h.elapsed() < h.plan.impactAt) maxSlide = Math.max(maxSlide, Math.hypot(+m[1]!, +m[2]!));
      }
      expect(maxSlide, `${total}`).toBeLessThanOrEqual(C.pullPx + 4);
      h.cancel();
    }
  });

  it('Tier 4: the whole view bends in (edge streaks), the dark beat holds near-black with a pinpoint, then the blow-out lands once', () => {
    const { h, f, onImpact } = run({ total: 40, formation: formationOf([40], 40) });
    expect(h.plan.blackout).toBe(true);
    f.tick(h.plan.collapseAt - 40, 4);
    expect(h.scene!.liveRays).toBeGreaterThan(4);
    f.tick(h.plan.collapseEnd + (h.plan.impactAt - h.plan.collapseEnd) / 2 - h.elapsed(), 4);
    expect(onImpact).not.toHaveBeenCalled();
    expect(h.scene!.darkAlpha).toBeGreaterThan(0.85);
    f.tick(h.plan.impactAt - h.elapsed() + 8, 4);
    expect(onImpact).toHaveBeenCalledTimes(1);
    f.tick(400, 8);
    expect(h.scene!.darkAlpha).toBe(0);
    f.tick(h.plan.endAt + 3000, 8);
    expect(onImpact).toHaveBeenCalledTimes(1);
    expect(f.hooked()).toBe(0);
  });

  it('works in both directions at every tier, within the caps (sprites and streak meshes pooled)', () => {
    for (const side of ['player', 'opp'] as const) {
      for (const total of [3, 8, 14, 40]) {
        const a = side === 'player' ? { x: 100, y: 800 } : { x: 1400, y: 150 };
        const d = side === 'player' ? { x: 1400, y: 150 } : { x: 100, y: 800 };
        const { h, f, onImpact } = run({ side, attacker: a, defender: d, total, formation: formationOf([total], total) });
        let peakS = 0;
        for (let t = 0; t < h.plan.impactAt + 400; t += 16) { f.tick(16, 16); peakS = Math.max(peakS, h.scene!.liveSprites); }
        expect(onImpact, `${side} ${total}`).toHaveBeenCalledTimes(1);
        expect(peakS).toBeLessThanOrEqual(MAX_HORIZON_SPRITES);
        expect(h.scene!.trailCount).toBeLessThanOrEqual(MAX_HORIZON_RAYS);
        // the hole opens on the struck side, between its portrait centre and the striker
        expect(Math.hypot(h.hole.x - d.x, h.hole.y - d.y)).toBeCloseTo(80 * C.holeOffset, 4);
        h.cancel();
      }
    }
  });

  it('slow motion stretches real time but the impact is still the same sequence beat', () => {
    const { h, f, onImpact } = run({ speed: 0.25 });
    f.tick(h.plan.impactAt * 4 - 40, 4);
    expect(onImpact).not.toHaveBeenCalled();
    f.tick(60, 4);
    expect(onImpact).toHaveBeenCalledTimes(1);
    h.cancel();
  });

  it('finish() before impact still lands the blow once and ends; cancel() never lands it and restores everything', () => {
    const a = run();
    a.f.tick(600);
    a.h.finish();
    expect(a.onImpact).toHaveBeenCalledTimes(1);
    expect(a.onDone).toHaveBeenCalledTimes(1);
    expect(a.f.hooked()).toBe(0);
    expect(a.root.children).toHaveLength(0);
    const b = run({ total: 40 });
    b.f.tick(b.h.plan.collapseEnd + 60);
    b.h.cancel();
    b.f.tick(5000);
    expect(b.onImpact).not.toHaveBeenCalled();
    expect(b.onDone).not.toHaveBeenCalled();
    expect(b.host.querySelector('.hblast')).toBeNull();
    expect(b.camera.style.transform).toBe('');
    expect(b.attackerEl.style.transform).toBe('translateX(3px)');
    expect(b.defenderEl.style.transform).toBe('');
    expect(b.root.children).toHaveLength(0);
  });

  it('reduced motion: no Pixi layer, no camera or portrait move, just fades; the blow lands once', () => {
    const { h, f, root, onImpact, camera, host, defenderEl, attackerEl } = run({ reduced: true, total: 40, formation: formationOf([40], 40) });
    expect(root.children).toHaveLength(0);
    expect(h.scene).toBeNull();
    f.tick(h.plan.impactAt + 16);
    expect(onImpact).toHaveBeenCalledTimes(1);
    expect(camera.style.transform).toBe('');
    expect(defenderEl.style.transform).toBe('');
    expect(attackerEl.style.transform).toBe('translateX(3px)');
    expect(host.querySelector('.hblast-total-n')!.textContent).toBe('40');
    f.tick(h.plan.endAt);
    expect(f.hooked()).toBe(0);
  });

  it('the safety timer lands the blow if frames never come (a hidden tab)', () => {
    vi.useFakeTimers();
    try {
      const onImpact = vi.fn();
      const h = playHeroHorizon({
        formation: formationOf([25], 25), total: 25, attacker: { x: 0, y: 0 }, defender: { x: 800, y: 0 },
        cfg: C, reduced: false, onImpact, frames: () => () => {}, textures: TEX, sound: false,
        mount: () => () => {}, host: null, camera: null,
      });
      vi.advanceTimersByTime(h.plan.endAt + 2600);
      expect(onImpact).toHaveBeenCalledTimes(1);
      expect(h.done).toBe(true);
    } finally { vi.useRealTimers(); }
  });

  it('the tidal stretch is transform only, reaches along the line to the hole, and is null at rest', () => {
    expect(stretchTransform({ x: 1, y: 0 }, 0, 0.2, 10)).toBeNull();
    const css = stretchTransform({ x: 0, y: -1 }, 1, 0.2, 10)!;
    expect(css).toMatch(/^translate\(0\.00px, -10\.00px\) rotate\(-1\.5708rad\) scale\(1\.2000, 0\.8900\) rotate\(1\.5708rad\)$/);
  });
});

describe('the scene (headless Pixi)', () => {
  const geom = { a: A, d: D, hole: horizonHole(A, D, 100, C), r: 100, ar: 100, reach: 1400, spin: 1 as const };
  const colors = { light: 0xffe6bf, ring: 0xfff7e6, disc: 0xffb066, side: 0x7d8bff, shadow: 0x020106 };
  const look = {
    openMs: C.openMs, photonGlow: C.photonGlow, ringAlpha: C.ringAlpha, starDrift: C.starDrift, starSize: C.starSize, arcStretch: C.arcStretch,
    secondImage: C.secondImage, rayTrailMs: C.rayTrailMs, rayWidth: C.rayWidth, rayCapture: C.rayCapture, lensRingGrow: C.lensRingGrow,
    lensRingMs: C.lensRingMs, discSize: C.discSize, discFlat: C.discFlat, discTilt: C.discTilt, discSpin: C.discSpin, blowRing: C.blowRing, flashAlpha: C.flashAlpha,
  };
  const playScene = (p: typeof P4): { sc: HeroHorizonScene; peakS: number; peakMeshes: number; drained: boolean } => {
    const sc = new HeroHorizonScene(TEX, colors, look, p, geom, 1, 5);
    let peakS = 0, peakMeshes = 0, t = 0;
    let ri = 0;
    const meshes = (): number => { let n = 0; const walk = (c: Container): void => { for (const ch of c.children) { if (ch instanceof MeshSimple && ch.visible) n++; walk(ch as Container); } }; walk(sc.root); return n; };
    let drained = false;
    while (t < p.endAt + 4000) {
      if (t <= p.chargeAt && t + 16 > p.chargeAt) sc.charge(p.openAt - p.chargeAt);
      if (t <= p.openAt && t + 16 > p.openAt) sc.open();
      while (ri < p.rings.length && p.rings[ri]! < t + 16) sc.lensRing(ri++);
      if (t <= p.collapseAt && t + 16 > p.collapseAt) sc.collapse(p.collapseEnd - p.collapseAt);
      if (t <= p.impactAt && t + 16 > p.impactAt) sc.impact({ x: 1, y: 0 });
      const alive = sc.update(16);
      t += 16;
      peakS = Math.max(peakS, sc.liveSprites); peakMeshes = Math.max(peakMeshes, meshes());
      for (const ch of sc.root.children) for (const s of (ch as Container).children) expect(Number.isFinite(s.position.x) && Number.isFinite(s.position.y)).toBe(true);
      if (!alive && t > p.impactAt) { drained = true; break; }
    }
    return { sc, peakS, peakMeshes, drained };
  };

  it('every tier stays inside the caps, draws only finite positions, drains, and destroy leaves nothing', () => {
    for (const p of [P1, P2, P3, P4]) {
      const { sc, peakS, peakMeshes, drained } = playScene(p);
      expect(peakS, `tier ${p.tier}`).toBeLessThanOrEqual(MAX_HORIZON_SPRITES);
      expect(peakMeshes).toBeLessThanOrEqual((MAX_HORIZON_RAYS + MAX_HORIZON_RINGS) * 2);
      expect(sc.trailCount).toBeLessThanOrEqual(MAX_HORIZON_RAYS);
      expect(sc.ringCount).toBeLessThanOrEqual(MAX_HORIZON_RINGS);
      expect(sc.liveRings).toBe(0);
      expect(drained, `tier ${p.tier} drains`).toBe(true);
      expect(sc.liveRays).toBe(0);
      expect(sc.liveSparks).toBe(0);
      sc.destroy();
      expect(sc.root.destroyed).toBe(true);
      sc.destroy(); // twice is harmless
    }
  });

  it('the hole: dark disc inside a brighter Einstein ring while it holds; a pinpoint only after the collapse', () => {
    const sc = new HeroHorizonScene(TEX, colors, look, P2, geom, 1, 5);
    let t = 0;
    while (t < (P2.openAt + P2.collapseAt) / 2) { sc.update(16); t += 16; }
    expect(sc.holeRadius).toBeCloseTo(P2.hole * 100, -1);
    expect(sc.ringRadius / sc.holeRadius).toBeGreaterThan(1.5);
    while (t < P2.collapseEnd + 8) { sc.update(16); t += 16; }
    expect(sc.holeRadius).toBe(0);
    sc.destroy();
  });

  it('clear() drops everything in flight at once; the streak trails are reused, not regrown', () => {
    const sc = new HeroHorizonScene(TEX, colors, look, P4, geom, 1, 5);
    let t = 0;
    while (t < P4.collapseAt) { sc.update(16); t += 16; }
    expect(sc.liveRays).toBeGreaterThan(0);
    const made = sc.trailCount;
    sc.clear();
    expect(sc.liveRays).toBe(0);
    expect(sc.liveFx).toBe(0);
    expect(sc.trailCount).toBe(made);
    sc.destroy();
  });
});
