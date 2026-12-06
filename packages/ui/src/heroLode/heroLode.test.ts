// @vitest-environment jsdom
/**
 * THE LODESTONE HERO ATTACK (an Epic; the owner approved the rebuilt sketch 2026-12-06): the two heroes become the poles
 * of a magnet and about two thousand filings snap into its field lines. This suite covers the tier mapping SHARED with
 * every style (four looks, a knockout plays Tier 4); the tuner defaults + clamping; the pure field (a real dipole from
 * the real portraits, both directions, any screen; the filings bright and dense by the poles; the lines land on the
 * target); the pure plan (one pulse, three pulses, the stream, the flip and the pour; the impact beat; reduced motion;
 * determinism); the camera; the runner on the shared clock (the consequence lands exactly ONCE, on the impact, never on
 * a pulse or the flip; both directions; slow motion; finish / cancel / unmount; every portrait and camera restored); and
 * the headless scene (one batched draw for the filings, the caps, it drains, destroy leaves nothing). There is no
 * cosmetic yet, so nothing here checks the catalog.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Container, ParticleContainer, Texture } from 'pixi.js';
import { HERO_ATTACK_TIER_THRESHOLDS, tierOf as sharedTierOf } from '../heroAttack/tiers';
import { DEV_HERO_ATTACK_CHOICES } from '../heroBlast/heroAttackStyle';
import {
  LODE_CAPS, HERO_LODE_DEFAULTS, HERO_LODE_RANGES, clampHeroLodeValue, heroLodeConfigJson, lodeCameraAt, lodeCameraFocus,
  lodeCues, lodePlan, sanitizeHeroLodeConfig, type HeroLodeConfig, type HeroLodeNumKey,
} from './heroLodeConfig';
import { MAX_FILINGS, buildFilings, buildLines, fieldAt, fieldBox, fieldGeo, lineAt } from './heroLodeField';
import { HeroLodeScene, MAX_LODE_RINGS, MAX_LODE_SPRITES, MAX_LODE_STREAKS, RING_SEG, STREAK_PTS, type HeroLodeTextures } from './heroLodeScene';
import { lodeSeed, playHeroLode, type HeroLodeOptions } from './heroLode';
import { SPEC } from '../HeroLodeTuner';
import { formationOf, leadInOf } from '../heroAttack/formationFixtures';

const W = Texture.WHITE;
const TEX: HeroLodeTextures = { glow: W, spark: W, streak: W, ring: W, beam: W, ribbonSoft: W, ribbonBody: W, sigil: W, star: W, filing: W, needle: W, poleRing: W };
const C = HERO_LODE_DEFAULTS;
const plan = (values: number[], total: number, reduced = false, knockout = false) => lodePlan({ total, distance: 1600, reduced, knockout, leadIn: leadInOf(values, reduced) }, C);
const A = { x: 260, y: 860 }, D = { x: 1640, y: 200 };
const VIEW = { w: 1920, h: 1080 };
const P1 = plan([2, 1], 3), P2 = plan([3, 3, 2], 8), P3 = plan([3, 3, 3, 3, 2], 14), P4 = plan([6, 6, 6, 6, 6, 5, 5], 40);

describe('the damage tiers (shared with every style)', () => {
  it('steps up on exactly the shared blows: Tier 1: 1-5, Tier 2: 6-11, Tier 3: 12-19, Tier 4: 20+; a knockout plays Tier 4', () => {
    expect({ tier2At: C.tier2At, tier3At: C.tier3At, tier4At: C.tier4At }).toEqual(HERO_ATTACK_TIER_THRESHOLDS);
    for (let d = 0; d <= 60; d++) expect(plan([d], d).tier, `dmg ${d}`).toBe(sharedTierOf(d));
    expect(plan([3], 3, false, true).tier).toBe(4);
    expect(plan([3], 3, false, true).level).toBe('t4');
  });

  it('an Epic plays all four looks: one pulse, three pulses, the stream, the flip and pour', () => {
    expect([P1, P2, P3, P4].map((p) => p.level)).toEqual(['t1', 't2', 't3', 't4']);
    expect([P1, P2, P3, P4].map((p) => p.pulses.length)).toEqual([1, 3, 0, 0]);
    expect([P1, P2, P3, P4].map((p) => p.streamAt !== null)).toEqual([false, false, true, false]);
    expect([P1, P2, P3, P4].map((p) => p.flipAt !== null && p.pourAt !== null && p.trembleAt !== null)).toEqual([false, false, false, true]);
    // Tier 1 aligns a band; every other look the whole board.
    expect([P1, P2, P3, P4].map((p) => p.band > 0)).toEqual([true, false, false, false]);
  });
});

describe('the tuner values', () => {
  it('every shipped default sits inside its slider range, and colours are #rrggbb', () => {
    for (const [k, [min, max, step]] of Object.entries(HERO_LODE_RANGES)) {
      const v = C[k as HeroLodeNumKey];
      expect(v, k).toBeGreaterThanOrEqual(min);
      expect(v, k).toBeLessThanOrEqual(max);
      expect(step, k).toBeGreaterThan(0);
    }
    for (const k of ['colorFiling', 'colorPulse', 'colorNorth', 'colorSouth', 'colorShade', 'colorPlayer', 'colorFoe'] as const) expect(C[k]).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('clamps numbers into range; junk falls back to the default; colours must be #rrggbb; unknown keys drop', () => {
    expect(clampHeroLodeValue('t2Pulses', 99)).toBe(5);
    expect(clampHeroLodeValue('maxFilings', 99999)).toBe(2200);
    expect(clampHeroLodeValue('maxFilings', Number.NaN)).toBe(C.maxFilings);
    expect(clampHeroLodeValue('swingMs', 'abc')).toBe(C.swingMs);
    expect(clampHeroLodeValue('swingMs', '300')).toBe(300);
    expect(clampHeroLodeValue('colorNorth', '#ABCDEF')).toBe('#abcdef');
    expect(clampHeroLodeValue('colorSouth', 'red')).toBe(C.colorSouth);
    expect(clampHeroLodeValue('sfxClangClip', '  fx/x  ')).toBe('fx/x');
    expect(clampHeroLodeValue('nope' as keyof HeroLodeConfig, 1)).toBeUndefined();
    expect(sanitizeHeroLodeConfig({ t1ImpactMs: -5, junk: 3 }).t1ImpactMs).toBe(400);
    expect(sanitizeHeroLodeConfig('junk')).toEqual(C);
  });

  it('every config key has a tuner control; Copy JSON leaves the preview-only keys out; the style row offers lode', () => {
    const keys = new Set(SPEC.controls.map((c) => c.key));
    for (const k of Object.keys(C)) expect(keys.has(k as never), k).toBe(true);
    const json = JSON.parse(heroLodeConfigJson(C)) as Record<string, unknown>;
    expect(json.previewDamage).toBeUndefined();
    expect(json.t2Pulses).toBe(3);
    expect(SPEC.controls.find((c) => c.key === 'attackStyle')?.options).toContain('lode');
    expect(DEV_HERO_ATTACK_CHOICES).toContain('lode');
    const labels = SPEC.actions?.map((a) => a.label) ?? [];
    for (const l of ['▶ Tier 1 (3)', '▶ Tier 2 (8)', '▶ Tier 3 (12)', '▶ Tier 4 (40)', '▶ Foe tier 4 (40)']) expect(labels).toContain(l);
  });
});

describe('the field (pure)', () => {
  const g = fieldGeo(A, D, 120, 120);
  const box = fieldBox(A, D, 120, VIEW);

  it('is a real dipole: it points away from the striker and into the struck hero, and is symmetric when they swap', () => {
    const nearA = fieldAt(g, A.x + 200, A.y, { x: 0, y: 0 });
    expect(nearA.x).toBeGreaterThan(0); // away from the striker
    const nearD = fieldAt(g, D.x - 200, D.y, { x: 0, y: 0 });
    expect(nearD.x).toBeGreaterThan(0); // into the struck hero
    const mid = { x: (A.x + D.x) / 2, y: (A.y + D.y) / 2 };
    const f = fieldAt(g, mid.x, mid.y, { x: 0, y: 0 });
    const toD = { x: D.x - A.x, y: D.y - A.y };
    expect(f.x * toD.x + f.y * toD.y).toBeGreaterThan(0);
    // The foe strikes: the same picture, every arrow reversed.
    const back = fieldGeo(D, A, 120, 120);
    const r = fieldAt(back, mid.x, mid.y, { x: 0, y: 0 });
    expect(r.x).toBeCloseTo(-f.x, 12);
    expect(r.y).toBeCloseTo(-f.y, 12);
  });

  it('about two thousand filings, never more than the cap, none inside a portrait; bright AND dense by the poles, faint across the middle', () => {
    const f = buildFilings(g, box, 7, 2000);
    expect(f.n).toBeGreaterThan(1500);
    expect(f.n).toBeLessThanOrEqual(2000);
    const mid = { x: (A.x + D.x) / 2, y: (A.y + D.y) / 2 };
    let nearS = 0, nearN = 0, midS = 0, midN = 0;
    for (let i = 0; i < f.n; i++) {
      const da = Math.hypot(f.x[i]! - A.x, f.y[i]! - A.y), dd = Math.hypot(f.x[i]! - D.x, f.y[i]! - D.y);
      expect(Math.min(da - 120, dd - 120)).toBeGreaterThan(0);
      expect(Math.abs(f.d[i]!)).toBeLessThanOrEqual(Math.PI / 2 + 1e-6); // the shortest swing (a filing has no head)
      if (Math.min(da, dd) < 300) { nearS += f.s[i]!; nearN++; } else if (Math.hypot(f.x[i]! - mid.x, f.y[i]! - mid.y) < 220) { midS += f.s[i]!; midN++; }
    }
    expect(nearS / nearN).toBeGreaterThan(2 * (midS / midN));
    // Density: filings per px^2 by the poles beat the middle.
    expect(nearN / (2 * Math.PI * (300 * 300 - 130 * 130))).toBeGreaterThan(midN / (Math.PI * 220 * 220));
    expect(buildFilings(g, box, 7, MAX_FILINGS * 4, 2).n).toBeLessThanOrEqual(MAX_FILINGS * 4);
    expect(buildFilings(g, box, 7, 300).n).toBeLessThanOrEqual(300);
  });

  it('each filing swings onto the field: its resting angle plus its swing lies along the field line (mod half a turn)', () => {
    const f = buildFilings(g, box, 3, 400);
    for (let i = 0; i < f.n; i++) {
      const end = f.a0[i]! + f.d[i]!;
      const diff = Math.abs(Math.sin(end - f.fa[i]!));
      expect(diff).toBeLessThan(1e-4);
    }
  });

  it('is seeded: the same fight scatters the same filings', () => {
    const a = buildFilings(g, box, 11, 800), b = buildFilings(g, box, 11, 800);
    expect(Array.from(a.x)).toEqual(Array.from(b.x));
    expect(Array.from(a.a0)).toEqual(Array.from(b.a0));
  });

  it('the field lines leave the striker and land on the struck hero, centre first; both directions; a phone screen too', () => {
    for (const [a, d, r, view] of [[A, D, 120, VIEW], [D, A, 120, VIEW], [{ x: 120, y: 300 }, { x: 720, y: 90 }, 48, { w: 844, h: 390 }]] as const) {
      const geo = fieldGeo(a, d, r, r);
      const lines = buildLines(geo, fieldBox(a, d, r, view));
      expect(lines.length).toBeGreaterThanOrEqual(5);
      expect(lines[0]!.k).toBe(0);
      for (const L of lines) {
        const p0 = lineAt(L, 0, { x: 0, y: 0 }), p1 = lineAt(L, L.len, { x: 0, y: 0 });
        expect(Math.hypot(p0.x - a.x, p0.y - a.y)).toBeLessThan(r * 1.3);
        expect(Math.hypot(p1.x - d.x, p1.y - d.y)).toBeLessThan(r * 1.15);
        expect(L.len).toBeGreaterThan(geo.dist * 0.6);
      }
      // the central line is nearly straight; the outer ones bow out
      expect(lines[0]!.len).toBeLessThan(geo.dist * 1.05);
      expect(lines[lines.length - 1]!.len).toBeGreaterThan(lines[0]!.len);
    }
  });

  it('lineAt walks the arc length and clamps at both ends', () => {
    const L = buildLines(g, box)[0]!;
    const mid = lineAt(L, L.len / 2, { x: 0, y: 0 });
    expect(Number.isFinite(mid.x) && Number.isFinite(mid.y)).toBe(true);
    expect(lineAt(L, -50, { x: 0, y: 0 })).toEqual({ x: L.xs[0], y: L.ys[0] });
    expect(lineAt(L, L.len + 50, { x: 0, y: 0 })).toEqual({ x: L.xs[L.xs.length - 1], y: L.ys[L.ys.length - 1] });
  });
});

describe('the plan', () => {
  it('the shipped per-tier timeline (ms after the formation): impact and end', () => {
    expect([P1, P2, P3, P4].map((p) => [p.impactAt - p.chargeAt, p.endAt - p.chargeAt])).toEqual([[820, 1600], [1020, 1900], [1300, 2500], [2120, 3300]]);
  });

  it('every pulse leaves before the impact and they land together ON it; Tier 4 trembles, flips, then pours, all before the impact', () => {
    for (const p of [P1, P2]) for (const at of p.pulses) { expect(at).toBeGreaterThan(p.chargeAt); expect(at).toBeLessThan(p.impactAt); }
    expect(P3.streamAt!).toBeLessThan(P3.impactAt);
    expect(P4.trembleAt!).toBeLessThan(P4.flipAt!);
    expect(P4.flipAt!).toBeLessThan(P4.pourAt!);
    expect(P4.pourAt!).toBeLessThan(P4.impactAt);
  });

  it('only ONE impact cue; the cues are in time order; the end is last', () => {
    for (const p of [P1, P2, P3, P4]) {
      const q = lodeCues(p);
      expect(q.filter((c) => c.kind === 'impact')).toHaveLength(1);
      for (let i = 1; i < q.length; i++) expect(q[i]!.at).toBeGreaterThanOrEqual(q[i - 1]!.at);
      expect(q[q.length - 1]!.kind).toBe('end');
    }
    expect(lodeCues(P4).map((c) => c.kind)).toEqual(['charge', 'align', 'tremble', 'flip', 'pour', 'impact', 'end']);
    expect(lodeCues(P2).filter((c) => c.kind === 'pulse')).toHaveLength(3);
  });

  it('escalates per tier: shake, zoom, dim and needles grow', () => {
    const ps = [P1, P2, P3, P4];
    for (let i = 1; i < 4; i++) {
      expect(ps[i]!.shakePx).toBeGreaterThan(ps[i - 1]!.shakePx);
      expect(ps[i]!.zoom).toBeGreaterThan(ps[i - 1]!.zoom);
      expect(ps[i]!.dim).toBeGreaterThan(ps[i - 1]!.dim);
      expect(ps[i]!.needles).toBeGreaterThan(ps[i - 1]!.needles);
    }
  });

  it('the caps always hold, whatever the sliders say', () => {
    const wild = { ...C, t2Pulses: 999, t3Rivers: 99, t4Needles: 999, t4Shake: 999, t4Zoom: 9 } as HeroLodeConfig;
    const p2 = lodePlan({ total: 8, distance: 1600 }, wild);
    expect(p2.pulses.length).toBeLessThanOrEqual(LODE_CAPS.pulses);
    const p4 = lodePlan({ total: 40, distance: 1600 }, wild);
    expect(p4.needles).toBeLessThanOrEqual(LODE_CAPS.needles);
    expect(p4.shakePx).toBeLessThanOrEqual(LODE_CAPS.shakePx);
    expect(p4.zoom).toBeLessThanOrEqual(LODE_CAPS.zoom);
    expect(lodePlan({ total: 14, distance: 1600 }, wild).rivers).toBeLessThanOrEqual(LODE_CAPS.rivers);
  });

  it('reduced motion: no field, pulses, shake, zoom or dim; the blow still lands once', () => {
    const p = plan([40], 40, true);
    expect(p.reduced).toBe(true);
    expect([p.pulses.length, p.shakePx, p.zoom, p.dim, p.needles]).toEqual([0, 0, 0, 0, 0]);
    expect(lodeCues(p).map((c) => c.kind)).toEqual(['impact', 'end']);
  });

  it('is deterministic', () => {
    expect(plan([3, 3, 3, 3, 2], 14)).toEqual(P3);
    expect(lodeSeed(14, 1500, 'player')).toBe(lodeSeed(14, 1500, 'player'));
    expect(lodeSeed(14, 1500, 'player')).not.toBe(lodeSeed(14, 1500, 'opp'));
  });
});

describe('the camera', () => {
  it('pushes in as the field builds, punches on the impact, shakes along the blow, rests by the end', () => {
    const before = lodeCameraAt(P2, C, P2.chargeAt + 400);
    expect(before.zoom).toBeGreaterThan(1);
    const hit = lodeCameraAt(P2, C, P2.impactAt);
    expect(hit.zoom).toBeGreaterThan(before.zoom);
    const dir = { x: 0.8, y: -0.6 };
    const kick = lodeCameraAt(P2, C, P2.impactAt + 1, dir);
    expect(kick.x * dir.x + kick.y * dir.y).toBeGreaterThan(0);
    const rest = lodeCameraAt(P4, C, P4.endAt);
    expect(rest.zoom).toBeCloseTo(1, 2);
  });

  it('anchors on the striker, glides to the struck hero with the force, and is the struck hero at the impact', () => {
    expect(lodeCameraFocus(P2, P2.chargeAt, A, D)).toEqual(A);
    expect(lodeCameraFocus(P2, P2.impactAt, A, D)).toEqual(D);
    expect(lodeCameraFocus(P4, P4.flipAt!, A, D)).toEqual(A);
    const mid = lodeCameraFocus(P4, (P4.pourAt! + P4.impactAt) / 2, A, D);
    expect(mid.x).toBeGreaterThan(A.x);
    expect(mid.x).toBeLessThan(D.x);
  });
});

/** A manual frame source: the test owns the clock. */
function manualFrames(): { frames: HeroLodeOptions['frames']; tick: (ms: number, step?: number) => void; hooked: () => number } {
  const fns: ((dt: number) => void)[] = [];
  return {
    frames: (fn) => { fns.push(fn); return () => { const i = fns.indexOf(fn); if (i >= 0) fns.splice(i, 1); }; },
    tick: (ms, step = 16) => { for (let t = 0; t < ms; t += step) [...fns].forEach((f) => f(step)); },
    hooked: () => fns.length,
  };
}

function run(over: Partial<HeroLodeOptions> = {}) {
  const f = manualFrames();
  const root = new Container();
  const onImpact = vi.fn();
  const onDone = vi.fn();
  const host = document.createElement('div');
  const camera = document.createElement('div');
  const attackerEl = document.createElement('div');
  const defenderEl = document.createElement('div');
  attackerEl.style.transform = 'translateX(3px)';
  document.body.append(host, camera);
  const h = playHeroLode({
    formation: formationOf([3, 2, 4], 9),
    total: 9, side: 'player', attacker: A, defender: D, defenderRadius: 120, attackerRadius: 120, view: VIEW,
    reduced: false, cfg: C, onImpact, onDone, frames: f.frames, textures: TEX, sound: false, safety: false,
    mount: (c) => { root.addChild(c); return () => root.removeChild(c); }, host, camera, attackerEl, defenderEl,
    ...over,
  });
  return { h, f, root, onImpact, onDone, host, camera, attackerEl, defenderEl };
}

describe('the runner (the shared clock)', () => {
  afterEach(() => { document.body.innerHTML = ''; });

  it('Tier 2: three pulses run down the field and the blow lands EXACTLY ONCE, on the impact (never on a pulse); ends clean', () => {
    const { h, f, root, onImpact, onDone, host, camera, attackerEl, defenderEl } = run({ total: 8, formation: formationOf([8], 8) });
    expect(h.plan.pulses).toHaveLength(3);
    expect(host.querySelector('.hblast.hlode')).not.toBeNull();
    expect(h.scene!.filingCount).toBeGreaterThan(1000);
    f.tick(h.plan.pulses[2]! + 40, 4);
    expect(onImpact).not.toHaveBeenCalled();
    expect(h.scene!.liveStreaks).toBe(3);
    expect(h.scene!.liveFilings).toBeGreaterThan(500);
    f.tick(h.plan.impactAt - h.elapsed() - 12, 4);
    expect(onImpact).not.toHaveBeenCalled();
    f.tick(24, 4);
    expect(onImpact).toHaveBeenCalledTimes(1);
    expect(camera.style.transform).toContain('scale(');
    expect(defenderEl.style.transform).toContain('translate(');
    expect(host.querySelector('.hblast-hit')!.textContent).toBe('-8');
    f.tick(h.plan.endAt - h.plan.impactAt + 32, 8);
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onImpact).toHaveBeenCalledTimes(1);
    expect(host.querySelector('.hblast')).toBeNull();
    expect(camera.style.transform).toBe('');
    expect(attackerEl.style.transform).toBe('translateX(3px)'); // restored to what it was
    expect(defenderEl.style.transform).toBe('');
    f.tick(4000, 16);
    expect(f.hooked()).toBe(0);
    expect(root.children).toHaveLength(0);
  });

  it('Tier 1: only a BAND of filings lights (the board beyond it stays dark); one pulse', () => {
    const t1 = run({ total: 3, formation: formationOf([3], 3) });
    const t2 = run({ total: 8, formation: formationOf([8], 8) });
    for (const r of [t1, t2]) r.f.tick(r.h.plan.impactAt - 30, 8);
    expect(t1.h.plan.pulses).toHaveLength(1);
    expect(t1.h.scene!.liveFilings).toBeLessThan(t2.h.scene!.liveFilings * 0.7);
    t1.h.cancel(); t2.h.cancel();
  });

  it('Tier 3: the filings near the heroes lift and STREAM into the target as streaks; needles bristle on the hit', () => {
    const { h, f, onImpact } = run({ total: 14, formation: formationOf([14], 14) });
    f.tick(h.plan.streamAt! + 200, 8);
    expect(h.scene!.flowing).toBeGreaterThan(50);
    expect(h.scene!.liveStreaks).toBeGreaterThan(0);
    f.tick(h.plan.impactAt - h.elapsed() + 8, 8);
    expect(onImpact).toHaveBeenCalledTimes(1);
    expect(h.scene!.absorbed).toBeGreaterThan(50);
    expect(h.scene!.needlesUp).toBe(h.plan.needles);
    h.cancel();
  });

  it('Tier 4: the blow lands ONCE, on the impact (not on the flip or the pour); the whole board pours in; a shock ring', () => {
    const { h, f, onImpact } = run({ total: 40, formation: formationOf([40], 40) });
    f.tick(h.plan.flipAt! + 60, 8);
    expect(onImpact).not.toHaveBeenCalled();
    expect(h.scene!.liveRings).toBeGreaterThan(0); // the flip's front
    f.tick(h.plan.pourAt! - h.elapsed() + 200, 8);
    expect(onImpact).not.toHaveBeenCalled();
    expect(h.scene!.flowing).toBeGreaterThan(200);
    f.tick(h.plan.impactAt - h.elapsed() + 8, 8);
    expect(onImpact).toHaveBeenCalledTimes(1);
    f.tick(200, 8);
    expect(h.scene!.flowing).toBe(0);
    expect(h.scene!.absorbed).toBeGreaterThan(h.scene!.filingCount * 0.5);
    expect(h.scene!.liveRings).toBeGreaterThan(0);
    f.tick(h.plan.endAt + 3000, 8);
    expect(onImpact).toHaveBeenCalledTimes(1);
    expect(f.hooked()).toBe(0);
  });

  it('works in both directions at every tier, inside the caps, and every portrait and the camera come back', () => {
    for (const side of ['player', 'opp'] as const) {
      for (const total of [3, 8, 14, 40]) {
        const a = side === 'player' ? A : D;
        const d = side === 'player' ? D : A;
        const r = run({ side, attacker: a, defender: d, total, formation: formationOf([total], total) });
        let peakS = 0, peakK = 0;
        for (let t = 0; t < r.h.plan.endAt + 2000 && !(r.h.done && r.f.hooked() === 0); t += 16) {
          r.f.tick(16, 16);
          if (r.h.scene && !r.h.done) { peakS = Math.max(peakS, r.h.scene.liveSprites); peakK = Math.max(peakK, r.h.scene.liveStreaks); }
        }
        expect(r.onImpact, `${side} ${total}`).toHaveBeenCalledTimes(1);
        expect(peakS).toBeLessThanOrEqual(MAX_LODE_SPRITES);
        expect(peakK).toBeLessThanOrEqual(MAX_LODE_STREAKS);
        expect(r.camera.style.transform).toBe('');
        expect(r.defenderEl.style.transform).toBe('');
        expect(r.attackerEl.style.transform).toBe('translateX(3px)');
        expect(r.f.hooked()).toBe(0);
      }
    }
  });

  it('the field is built off the real portraits: the central line runs from the striker to the struck hero (both ways)', () => {
    for (const [a, d] of [[A, D], [D, A]] as const) {
      const { h } = run({ attacker: a, defender: d, total: 8, formation: formationOf([8], 8) });
      const L = h.scene!.fieldLines[0]!;
      const p0 = lineAt(L, 0, { x: 0, y: 0 }), p1 = lineAt(L, L.len, { x: 0, y: 0 });
      expect(Math.hypot(p0.x - a.x, p0.y - a.y)).toBeLessThan(160);
      expect(Math.hypot(p1.x - d.x, p1.y - d.y)).toBeLessThan(140);
      h.cancel();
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

  it('a replay plays the same: the same fight builds the same field and beats', () => {
    const a = run({ total: 40, formation: formationOf([40], 40) });
    const b = run({ total: 40, formation: formationOf([40], 40) });
    expect(a.h.plan).toEqual(b.h.plan);
    expect(a.h.scene!.filingCount).toBe(b.h.scene!.filingCount);
    a.f.tick(a.h.plan.pourAt! + 300, 8); b.f.tick(b.h.plan.pourAt! + 300, 8);
    expect(a.h.scene!.flowing).toBe(b.h.scene!.flowing);
    a.h.cancel(); b.h.cancel();
  });

  it('finish() before impact still lands the blow once and ends; cancel() never lands it; both leave nothing behind', () => {
    const a = run();
    a.f.tick(600);
    a.h.finish();
    expect(a.onImpact).toHaveBeenCalledTimes(1);
    expect(a.onDone).toHaveBeenCalledTimes(1);
    expect(a.f.hooked()).toBe(0);
    expect(a.root.children).toHaveLength(0);
    const b = run({ total: 40, formation: formationOf([40], 40) });
    b.f.tick(b.h.plan.pourAt! + 100);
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
      const h = playHeroLode({
        formation: formationOf([25], 25), total: 25, attacker: { x: 0, y: 0 }, defender: { x: 800, y: 0 }, view: VIEW,
        cfg: C, reduced: false, onImpact, frames: () => () => {}, textures: TEX, sound: false,
        mount: () => () => {}, host: null, camera: null,
      });
      vi.advanceTimersByTime(h.plan.endAt + 2600);
      expect(onImpact).toHaveBeenCalledTimes(1);
      expect(h.done).toBe(true);
    } finally { vi.useRealTimers(); }
  });
});

describe('the scene (headless Pixi)', () => {
  const COLORS = { filing: 0xdfe8ff, pulse: 0xcfe0ff, north: 0x6fb0ff, south: 0xff6a5c, shade: 0x060912 };
  const LOOK = {
    filingLen: 1, filingWidth: 1, bandFeather: 0.75, pulseTail: 150, pulseWidth: 1, riverTail: 190, riverWidth: 0.8, streamSpread: 260,
    liftReach: 4, swingMs: 240, flipSpread: 350, flipSwing: 280, fadeMs: 600, flash: 0.7, shockReach: 9, poleMs: 250, shade: 0.4, chains: 0.7, chainGap: 0.26,
  };
  const times = (p: typeof P4) => ({
    tier: p.tier, chargeAt: p.chargeAt, alignAt: p.alignAt, alignMs: p.alignMs, band: p.band, pulses: p.pulses, streamAt: p.streamAt,
    trembleAt: p.trembleAt, flipAt: p.flipAt, pourAt: p.pourAt, rivers: p.rivers, glow: p.glow, impactAt: p.impactAt,
  });

  it('the strips stay under the 100-vertex batch limit; every filing is drawn by two batched ParticleContainers, not a Graphics each', () => {
    expect(STREAK_PTS * 2).toBeLessThanOrEqual(100);
    expect((RING_SEG + 1) * 2).toBeLessThanOrEqual(100);
    const s = new HeroLodeScene(TEX, COLORS, LOOK, 1, 5, 2000);
    s.start(fieldGeo(A, D, 120, 120), fieldBox(A, D, 120, VIEW), times(P4));
    // The filings build over the lead-in frames, not in the first one: nothing is on stage straight after start.
    expect(s.root.children.filter((c) => c instanceof ParticleContainer)).toHaveLength(0);
    const pcs = (s.finishBuild(), s.root.children.filter((c) => c instanceof ParticleContainer)) as ParticleContainer[];
    // Two batched draws in all: the dark steel underlay and the light (never a Graphics per filing).
    expect(pcs).toHaveLength(2);
    for (const pc of pcs) expect(pc.particleChildren.length).toBe(s.filingCount);
    expect(s.filingCount).toBeGreaterThan(1500);
    s.destroy();
    // Ticked on its own clock, the build is whole by the time the charge lights the field.
    const s2 = new HeroLodeScene(TEX, COLORS, LOOK, 1, 5, 2000);
    s2.start(fieldGeo(A, D, 120, 120), fieldBox(A, D, 120, VIEW), times(P4));
    while (s2.clock < P4.chargeAt) s2.update(8);
    expect(s2.root.children.filter((c) => c instanceof ParticleContainer)).toHaveLength(2);
    s2.destroy();
  });

  it('a whole Tier 4 stays inside the caps, draws finite geometry every frame, drains, and destroy leaves nothing', () => {
    const s = new HeroLodeScene(TEX, COLORS, LOOK, 1, 5, 2000);
    s.start(fieldGeo(A, D, 120, 120), fieldBox(A, D, 120, VIEW), times(P4));
    let peakS = 0, peakR = 0, peakK = 0;
    let alive = true;
    for (let t = 0; t < P4.endAt + 3000 && alive; t += 16) {
      if (Math.abs(s.clock - P4.flipAt!) < 8) s.flip();
      if (Math.abs(s.clock - P4.pourAt!) < 8) s.pour();
      if (Math.abs(s.clock - P4.impactAt) < 8) s.impact({ tier: 4, needles: P4.needles, needleLen: P4.needleLen });
      alive = s.update(16);
      peakS = Math.max(peakS, s.liveSprites); peakR = Math.max(peakR, s.liveRings); peakK = Math.max(peakK, s.liveStreaks);
      for (const p of s.filingLayer!.particleChildren) {
        expect(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.rotation) && Number.isFinite(p.scaleX)).toBe(true);
      }
    }
    expect(alive).toBe(false);
    expect(peakS).toBeLessThanOrEqual(MAX_LODE_SPRITES);
    expect(peakR).toBeLessThanOrEqual(MAX_LODE_RINGS);
    expect(peakK).toBeLessThanOrEqual(MAX_LODE_STREAKS);
    expect(s.liveFilings).toBe(0);
    s.destroy();
    expect(s.root.destroyed).toBe(true);
  });

  it('clear() drops everything in flight at once', () => {
    const s = new HeroLodeScene(TEX, COLORS, LOOK, 1, 5, 800);
    s.start(fieldGeo(A, D, 120, 120), fieldBox(A, D, 120, VIEW), times(P2));
    for (let t = 0; t < P2.impactAt - 50; t += 16) s.update(16);
    expect(s.liveStreaks).toBeGreaterThan(0);
    s.clear();
    expect(s.liveStreaks).toBe(0);
    expect(s.liveFilings).toBe(0);
    s.destroy();
  });
});
