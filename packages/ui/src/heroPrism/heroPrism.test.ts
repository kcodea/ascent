// @vitest-environment jsdom
/**
 * THE PRISM HERO ATTACK (an Epic): white light in, a spectrum out, the spectrum recombined. Covers the tier mapping
 * SHARED with every style; the tier -> look ladder (three colours / two crystals criss-crossing / stage lights / the
 * lance); the tuner defaults + clamping; the pure plan (the total is the engine's number, the landings are ticks, ONE
 * impact beat, reduced motion, determinism); the pure geometry (crystals, landings, the sweep locking on, the fold);
 * the camera; the runner on the shared clock (the consequence lands exactly ONCE on the impact beat; both directions;
 * slow motion; replay; finish / cancel / unmount restore every portrait and the camera); and the headless scene
 * (pooled, bounded, drains, destroy leaves nothing). There is no cosmetic yet, so nothing here checks the catalog.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Container, Sprite, Texture } from 'pixi.js';
import { HERO_ATTACK_TIER_THRESHOLDS, tierOf as sharedTierOf } from '../heroAttack/tiers';
import { DEV_HERO_ATTACK_CHOICES, HERO_ATTACK_STYLES } from '../heroBlast/heroAttackStyle';
import {
  PRISM_CAPS, PRISM_SPECTRUM, HERO_PRISM_DEFAULTS, HERO_PRISM_RANGES, beamSource, beamTip, clampHeroPrismValue, heroPrismConfigJson,
  lanceWidth, prismCameraAt, prismCameraFocus, prismCues, prismGeometry, prismPlan, prismTravelMs, sanitizeHeroPrismConfig, whiteReach,
  type HeroPrismConfig, type HeroPrismNumKey, type PrismPlan,
} from './heroPrismConfig';
import { HeroPrismScene, MAX_PRISM_SPRITES, type HeroPrismTextures } from './heroPrismScene';
import { prismSeed, playHeroPrism, type HeroPrismOptions } from './heroPrism';
import { SPEC } from '../HeroPrismTuner';
import { formationOf, leadInOf } from '../heroAttack/formationFixtures';

const W = Texture.WHITE;
const TEX: HeroPrismTextures = { glow: W, spark: W, streak: W, ring: W, beam: W, star: W, line: W, flare: W };
const C = HERO_PRISM_DEFAULTS;
const plan = (values: number[], total: number, distance = 1600, reduced = false) => prismPlan({ total, distance, reduced, leadIn: leadInOf(values, reduced) }, C);
const COLORS = { core: 0xffffff, accent: 0xcdeeff, side: 0x8fd4ff };
const A = { x: 200, y: 850 }, D = { x: 1500, y: 180 };
const P1 = plan([2, 1], 3), P2 = plan([3, 3, 2], 8), P3 = plan([3, 3, 3, 3, 2], 14), P4 = plan([6, 6, 6, 6, 6, 5, 5], 40);
const dist = (a: { x: number; y: number }, b: { x: number; y: number }): number => Math.hypot(a.x - b.x, a.y - b.y);

describe('the damage tiers (shared with every style)', () => {
  it('Prism steps up on exactly the shared blows: Tier 1: 1-5, Tier 2: 6-11, Tier 3: 12-19, Tier 4: 20+', () => {
    expect({ tier2At: C.tier2At, tier3At: C.tier3At, tier4At: C.tier4At }).toEqual(HERO_ATTACK_TIER_THRESHOLDS);
    for (let d = 0; d <= 60; d++) expect(plan([d], d).tier, `dmg ${d}`).toBe(sharedTierOf(d));
  });

  it('the approved ladder: one crystal and three colours / two crystals and six / stage lights / the lance', () => {
    expect([P1, P2, P3, P4].map((p) => p.crystals.length)).toEqual([1, 2, 1, 1]);
    expect([P1, P2, P3, P4].map((p) => p.beams.length)).toEqual([3, 6, 6, 6]);
    expect([P1, P2, P3, P4].map((p) => p.sweep)).toEqual([false, false, true, false]);
    expect([P1, P2, P3, P4].map((p) => p.fold)).toEqual([false, false, false, true]);
    // Tier 1 splits white into red, green and blue; the rest carry the whole spectrum, red to violet.
    expect(P1.beams.map((b) => b.color)).toEqual([PRISM_SPECTRUM[0], PRISM_SPECTRUM[3], PRISM_SPECTRUM[4]]);
    expect(P4.beams.map((b) => b.color)).toEqual([...PRISM_SPECTRUM]);
    // Tier 2: three colours per crystal
    expect(P2.beams.map((b) => b.crystal)).toEqual([0, 0, 0, 1, 1, 1]);
  });

  it('is a registered dev style', () => {
    expect(HERO_ATTACK_STYLES).toContain('prism');
    expect(DEV_HERO_ATTACK_CHOICES).toContain('prism');
  });
});

describe('the tuner values', () => {
  it('every shipped default sits inside its slider range, and colours are #rrggbb', () => {
    for (const [k, [min, max, step]] of Object.entries(HERO_PRISM_RANGES)) {
      const v = C[k as HeroPrismNumKey];
      expect(v, k).toBeGreaterThanOrEqual(min);
      expect(v, k).toBeLessThanOrEqual(max);
      expect(step, k).toBeGreaterThan(0);
    }
    for (const k of ['colorCore', 'colorAccent', 'colorPlayer', 'colorFoe'] as const) expect(C[k]).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('clamps numbers into range; junk falls back to the default; colours must be #rrggbb; unknown keys drop', () => {
    expect(clampHeroPrismValue('t3Beams', 99)).toBe(6);
    expect(clampHeroPrismValue('t1Crystals', 0)).toBe(1);
    expect(clampHeroPrismValue('beamGlow', -3)).toBe(1);
    expect(clampHeroPrismValue('lockMs', 99999)).toBe(800);
    expect(clampHeroPrismValue('lanceWidth', Number.NaN)).toBe(C.lanceWidth);
    expect(clampHeroPrismValue('lanceWidth', 'abc')).toBe(C.lanceWidth);
    expect(clampHeroPrismValue('lanceWidth', '30')).toBe(30);
    expect(clampHeroPrismValue('colorAccent', '#ABCDEF')).toBe('#abcdef');
    expect(clampHeroPrismValue('colorPlayer', 'purple')).toBe(C.colorPlayer);
    expect(clampHeroPrismValue('sfxBeamClip', '  fx/x  ')).toBe('fx/x');
    expect(clampHeroPrismValue('nope' as keyof HeroPrismConfig, 1)).toBeUndefined();
    expect(clampHeroPrismValue('toString' as keyof HeroPrismConfig, 1)).toBeUndefined();
    const s = sanitizeHeroPrismConfig({ t4Sparks: 400, colorCore: 'x', bogus: 3 });
    expect(s.t4Sparks).toBe(80);
    expect(s.colorCore).toBe(C.colorCore);
    expect('bogus' in s).toBe(false);
    expect(sanitizeHeroPrismConfig('junk')).toEqual(C);
  });

  it('every config key has a tuner control; Copy JSON leaves the preview-only keys out; the Play buttons cover every tier both ways', () => {
    const keys = new Set(SPEC.controls.map((c) => c.key));
    for (const k of Object.keys(C)) expect(keys.has(k as never), k).toBe(true);
    const json = JSON.parse(heroPrismConfigJson(C)) as Record<string, unknown>;
    expect(json.previewDamage).toBeUndefined();
    expect(json.previewParts).toBeUndefined();
    expect(json.t4FoldMs).toBe(C.t4FoldMs);
    expect(SPEC.controls.find((c) => c.key === 'attackStyle')?.options).toContain('prism');
    const labels = SPEC.actions?.map((a) => a.label) ?? [];
    for (const l of ['▶ Tier 1 (3)', '▶ Tier 2 (8)', '▶ Tier 3 (12)', '▶ Tier 4 (40)', '▶ Foe tier 1 (3)', '▶ Foe tier 4 (40)']) expect(labels).toContain(l);
    // player text: no em dashes, no "--"
    for (const c of SPEC.controls) expect(`${c.label} ${c.hint ?? ''}`, c.key).not.toMatch(/—|--/);
  });
});

describe('the plan', () => {
  it('the order of light: charge, the white beam, the split, the colours leave in turn and land, then ONE impact', () => {
    for (const p of [P1, P2, P3, P4]) {
      expect(p.fireAt).toBeGreaterThan(p.chargeAt);
      for (const cr of p.crystals) expect(cr.splitAt).toBeGreaterThan(cr.fireAt);
      for (const b of p.beams) {
        expect(b.leaveAt).toBeGreaterThanOrEqual(p.crystals[b.crystal]!.splitAt);
        expect(b.arriveAt).toBeGreaterThan(b.leaveAt);
        expect(b.arriveAt).toBeLessThanOrEqual(p.impactAt);
      }
      const kinds = prismCues(p).map((q) => q.kind);
      expect(kinds.filter((k) => k === 'impact')).toHaveLength(1);
      expect(kinds.filter((k) => k === 'arrive')).toHaveLength(p.beams.length);
      expect(kinds.lastIndexOf('arrive')).toBeLessThan(kinds.indexOf('impact'));
      expect(kinds[kinds.length - 1]).toBe('end');
      const ats = prismCues(p).map((q) => q.at);
      for (let i = 1; i < ats.length; i++) expect(ats[i]!).toBeGreaterThanOrEqual(ats[i - 1]!);
      expect(p.endAt).toBeGreaterThan(p.impactAt + 300);
    }
  });

  it('the impact beat per look: a beat after the last colour (1, 2), the lock (3), the end of the fold (4)', () => {
    const last = (p: PrismPlan): number => Math.max(...p.beams.map((b) => b.arriveAt));
    expect(P1.impactAt).toBe(last(P1) + C.t1HoldMs);
    expect(P2.impactAt).toBe(last(P2) + C.t2HoldMs);
    expect(P3.sweepAt).toBe(last(P3));
    expect(P3.lockAt).toBe(P3.sweepAt + C.t3SweepMs);
    expect(P3.impactAt).toBe(P3.lockAt + C.lockMs);
    expect(P4.foldAt).toBe(last(P4) + C.t4HoldMs);
    expect(P4.impactAt).toBe(P4.foldAt + C.t4FoldMs);
    // Every landing before the impact is a tick
    for (const p of [P1, P2, P3, P4]) expect(p.arrivals).toEqual(p.beams.map((b) => b.arriveAt).sort((a, b) => a - b));
  });

  it('Tier 2: the second crystal fires a beat after the first, so the two fans land interleaved', () => {
    expect(P2.crystals[1]!.fireAt).toBeGreaterThan(P2.crystals[0]!.fireAt);
    expect(P2.crystals.map((c) => c.side)).toEqual([1, -1]);
  });

  it('the total is the engine\'s number, a knockout plays Tier 4, reduced motion has no light, and it is deterministic', () => {
    expect(plan([7], 7.4).total).toBe(7);
    expect(prismPlan({ total: 2, distance: 1600, knockout: true }, C).tier).toBe(4);
    const r = plan([40], 40, 1600, true);
    expect(r.reduced).toBe(true);
    expect(r.beams).toEqual([]);
    expect(r.crystals).toEqual([]);
    expect(prismCues(r).map((q) => q.kind)).toEqual(['impact', 'end']);
    expect(plan([5, 4], 9)).toEqual(plan([5, 4], 9));
  });

  it('travel scales gently with distance (a sandbox box stays readable)', () => {
    expect(prismTravelMs(1600, 200)).toBe(200);
    expect(prismTravelMs(100, 200)).toBe(124);
    expect(prismTravelMs(99999, 200)).toBe(230);
    expect(prismTravelMs(Number.NaN, 200)).toBe(200);
  });

  it('caps hold whatever the sliders say', () => {
    const wild = { ...C, t4Beams: 99, t4Crystals: 9, t4Sparks: 999, t4Shake: 999, t4Zoom: 9 } as HeroPrismConfig;
    const p = prismPlan({ total: 40, distance: 1600 }, sanitizeHeroPrismConfig(wild));
    expect(p.beams.length).toBeLessThanOrEqual(PRISM_CAPS.beams);
    expect(p.crystals.length).toBeLessThanOrEqual(PRISM_CAPS.crystals);
    expect(p.sparks).toBeLessThanOrEqual(PRISM_CAPS.sparks);
    expect(p.shakePx).toBeLessThanOrEqual(PRISM_CAPS.shakePx);
    expect(p.zoom).toBeLessThanOrEqual(PRISM_CAPS.zoom);
  });
});

describe('the geometry', () => {
  const R = 80;

  it('one crystal sits on the line between the heroes; the white beam reaches it exactly at the split', () => {
    const g = prismGeometry(P1, A, D, R, C);
    const c = g.crystals[0]!;
    const along = ((c.x - A.x) * (D.x - A.x) + (c.y - A.y) * (D.y - A.y)) / dist(A, D) ** 2;
    expect(along).toBeCloseTo(C.crystalAlong, 3);
    expect(whiteReach(P1, 0, P1.crystals[0]!.fireAt - 1)).toBe(0);
    expect(whiteReach(P1, 0, P1.crystals[0]!.splitAt)).toBeCloseTo(1, 6);
  });

  it('Tier 2: the crystals sit either side of the line and their fans CRISS-CROSS at the portrait', () => {
    const g = prismGeometry(P2, A, D, R, C);
    const side = (p: { x: number; y: number }): number => Math.sign((p.x - A.x) * g.n.x + (p.y - A.y) * g.n.y);
    expect(side(g.crystals[0]!)).toBe(1);
    expect(side(g.crystals[1]!)).toBe(-1);
    // each crystal lands its colours on the OTHER side of the line
    for (let j = 0; j < 6; j++) {
      const b = P2.beams[j]!;
      const off = (g.lands[j]!.x - D.x) * g.n.x + (g.lands[j]!.y - D.y) * g.n.y;
      expect(Math.sign(off), `beam ${j}`).toBe(b.crystal === 0 ? -1 : 1);
    }
  });

  it('the colours land in spectrum order across the portrait, all on it', () => {
    const g = prismGeometry(P4, A, D, R, C);
    const offs = g.lands.map((l) => (l.x - D.x) * g.n.x + (l.y - D.y) * g.n.y);
    for (let i = 1; i < offs.length; i++) expect(offs[i]!).toBeGreaterThan(offs[i - 1]!);
    for (const l of g.lands) expect(dist(l, D)).toBeLessThanOrEqual(R);
  });

  it('a beam shoots from its crystal to its landing; nothing before it leaves', () => {
    const g = prismGeometry(P1, A, D, R, C);
    const b = P1.beams[1]!;
    expect(beamTip(P1, g, 1, b.leaveAt - 1, C)).toBeNull();
    const start = beamTip(P1, g, 1, b.leaveAt, C)!;
    expect(dist(start, g.crystals[0]!)).toBeLessThan(0.01);
    const land = beamTip(P1, g, 1, b.arriveAt, C)!;
    expect(dist(land, g.lands[1]!)).toBeLessThan(0.01);
  });

  it('Tier 3: the lights sweep well off the target, then LOCK onto its centre by the impact', () => {
    const g = prismGeometry(P3, A, D, R, C);
    let far = 0;
    for (let t = P3.sweepAt; t < P3.lockAt; t += 8) for (let j = 0; j < 6; j++) far = Math.max(far, dist(beamTip(P3, g, j, t, C)!, D));
    expect(far).toBeGreaterThan(R * 0.8);
    for (let j = 0; j < 6; j++) expect(dist(beamTip(P3, g, j, P3.impactAt, C)!, D)).toBeLessThan(0.5);
  });

  it('Tier 4: every colour folds in to lie along the lance; the lance swells through the fold and flares on the impact', () => {
    const g = prismGeometry(P4, A, D, R, C);
    const w = C.lanceWidth;
    for (let j = 0; j < 6; j++) {
      const tip = beamTip(P4, g, j, P4.impactAt, C, w)!;
      expect(dist(tip, D)).toBeLessThanOrEqual(w * 0.62 + 0.01);
      const src = beamSource(P4, g, j, P4.impactAt, w);
      expect(dist(src, g.crystals[0]!)).toBeLessThanOrEqual(w * 0.62 + 0.01);
    }
    expect(lanceWidth(P4, P4.foldAt - 1, w)).toBe(0);
    expect(lanceWidth(P4, (P4.foldAt + P4.impactAt) / 2, w)).toBeGreaterThan(0);
    expect(lanceWidth(P4, P4.impactAt + 1, w)).toBeGreaterThan(w);
    expect(lanceWidth(P1, P1.impactAt, w)).toBe(0);
  });

  it('a crystal never sits above the top of the screen; the light arrives from the crystal', () => {
    const g = prismGeometry(P2, { x: 200, y: 60 }, { x: 1500, y: 40 }, R, C, 36);
    for (const c of g.crystals) expect(c.y).toBeGreaterThanOrEqual(36);
    const g1 = prismGeometry(P1, A, D, R, C);
    const c = g1.crystals[0]!;
    expect(g1.dir.x).toBeCloseTo((D.x - c.x) / dist(D, c), 6);
    expect(Math.hypot(g1.dir.x, g1.dir.y)).toBeCloseTo(1, 6);
  });
});

describe('the camera', () => {
  it('pushes in through the charge, punches in on the impact and shakes ALONG the light; rests by the end', () => {
    const dir = { x: 0.6, y: -0.8 };
    for (const p of [P1, P3]) {
      const hit = prismCameraAt(p, C, p.impactAt, dir);
      expect(hit.zoom).toBeGreaterThan(1 + p.zoom);
      expect(hit.x * dir.x + hit.y * dir.y).toBeGreaterThan(p.shakePx * 0.5);
      const rest = prismCameraAt(p, C, p.endAt, dir);
      expect(rest.zoom).toBeCloseTo(1, 2);
      expect(Math.abs(rest.x) + Math.abs(rest.y)).toBeLessThan(0.8);
    }
  });

  it('Tier 4 builds through the fold, then punches hardest; the focus moves from the striker to the target', () => {
    const early = prismCameraAt(P4, C, P4.foldAt + 10);
    const late = prismCameraAt(P4, C, P4.impactAt - 10);
    expect(late.zoom).toBeGreaterThan(early.zoom);
    expect(prismCameraAt(P4, C, P4.impactAt + 1).zoom).toBeGreaterThan(prismCameraAt(P1, C, P1.impactAt + 1).zoom);
    expect(prismCameraFocus(P4, P4.fireAt, A, D)).toEqual(A);
    expect(prismCameraFocus(P4, P4.impactAt, A, D)).toEqual(D);
    expect(prismCameraAt(P4, C, P4.endAt).zoom).toBeCloseTo(1, 2);
    expect(prismCameraAt(plan([40], 40, 1600, true), C, 500)).toEqual({ zoom: 1, x: 0, y: 0 });
  });
});

/** A manual frame source: the test owns the clock. */
function manualFrames(): { frames: HeroPrismOptions['frames']; tick: (ms: number, step?: number) => void; hooked: () => number } {
  const fns: ((dt: number) => void)[] = [];
  return {
    frames: (fn) => { fns.push(fn); return () => { const i = fns.indexOf(fn); if (i >= 0) fns.splice(i, 1); }; },
    tick: (ms, step = 16) => { for (let t = 0; t < ms; t += step) [...fns].forEach((f) => f(step)); },
    hooked: () => fns.length,
  };
}

function run(over: Partial<HeroPrismOptions> = {}) {
  const f = manualFrames();
  const root = new Container();
  const onImpact = vi.fn();
  const onDone = vi.fn();
  const host = document.createElement('div');
  const camera = document.createElement('div');
  const attackerEl = document.createElement('div');
  const defenderEl = document.createElement('div');
  document.body.append(host, camera);
  const h = playHeroPrism({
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

  it('lands the blow EXACTLY ONCE, on the impact beat: never on a landing; ends clean and restores everything', () => {
    for (const total of [3, 8, 14, 40]) {
      const { h, f, root, onImpact, onDone, host, camera, attackerEl, defenderEl } = run({ total, formation: formationOf([total], total) });
      expect(host.querySelector('.hblast.hprism')).not.toBeNull();
      f.tick(h.plan.arrivals[h.plan.arrivals.length - 1]! + 8, 4);
      expect(onImpact, `${total}: not on a landing`).not.toHaveBeenCalled();
      expect(h.scene!.liveBeams).toBeGreaterThan(0);
      expect(h.scene!.liveCrystals).toBe(h.plan.crystals.length);
      f.tick(h.plan.impactAt - h.elapsed() - 12, 4);
      expect(onImpact).not.toHaveBeenCalled();
      f.tick(24, 4);
      expect(onImpact, `${total}`).toHaveBeenCalledTimes(1);
      expect(h.elapsed()).toBeGreaterThanOrEqual(h.plan.impactAt); // the clock never pauses on it
      expect(camera.style.transform).toContain('scale(');
      expect(defenderEl.style.transform).toContain('translate(');
      expect(host.querySelector('.hblast-hit')!.textContent).toBe(`-${total}`);
      f.tick(h.plan.endAt - h.plan.impactAt + 32, 8);
      expect(onDone).toHaveBeenCalledTimes(1);
      expect(onImpact).toHaveBeenCalledTimes(1);
      expect(host.querySelector('.hblast')).toBeNull();
      expect(camera.style.transform).toBe('');
      expect(attackerEl.style.transform).toBe('');
      expect(defenderEl.style.transform).toBe('');
      f.tick(4000, 16); // the sparks drain, then the updater unhooks and the layer unmounts
      expect(f.hooked()).toBe(0);
      expect(root.children).toHaveLength(0);
    }
  });

  it('the light is gone by the end: no beam or crystal still showing once the beams have faded', () => {
    const { h, f } = run({ total: 40, formation: formationOf([40], 40) });
    f.tick(h.plan.fadeAt + C.beamFadeMs + 40, 8);
    expect(h.scene!.liveBeams).toBe(0);
    expect(h.scene!.liveCrystals).toBe(0);
    h.cancel();
  });

  it('works in both directions at every tier, inside the sprite cap (the blow lands on whichever hero is struck)', () => {
    for (const side of ['player', 'opp'] as const) {
      for (const total of [3, 8, 14, 40]) {
        const a = side === 'player' ? { x: 100, y: 800 } : { x: 1400, y: 150 };
        const d = side === 'player' ? { x: 1400, y: 150 } : { x: 100, y: 800 };
        const { h, f, onImpact, attackerEl } = run({ side, attacker: a, defender: d, total, formation: formationOf([total], total) });
        let peak = 0;
        let kicked = false;
        for (let t = 0; t < h.plan.impactAt + 400; t += 16) {
          f.tick(16, 16);
          peak = Math.max(peak, h.scene!.liveSprites);
          if (attackerEl.style.transform.includes('translate(')) kicked = true;
        }
        expect(onImpact, `${side} ${total}`).toHaveBeenCalledTimes(1);
        expect(peak).toBeLessThanOrEqual(MAX_PRISM_SPRITES);
        expect(kicked, `${side} ${total}: the striker is kicked by its beam`).toBe(true);
        expect(h.geo.a).toEqual(a);
        expect(h.geo.d).toEqual(d);
        // the light arrives at the struck hero: every landing is on its portrait
        for (const l of h.geo.lands) expect(dist(l, d)).toBeLessThanOrEqual(80);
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

  it('a replay plays the same: the same fight places the same light on the same beats', () => {
    const a = run();
    const b = run();
    expect(a.h.plan).toEqual(b.h.plan);
    expect(a.h.geo).toEqual(b.h.geo);
    expect(prismSeed(9, 1400, 'player')).toBe(prismSeed(9, 1400, 'player'));
    expect(prismSeed(9, 1400, 'player')).not.toBe(prismSeed(9, 1400, 'opp'));
    a.h.cancel(); b.h.cancel();
  });

  it('finish() before impact still lands the blow once and ends; cancel() never lands it; both restore every element', () => {
    const a = run({ total: 14, formation: formationOf([14], 14) });
    a.f.tick(a.h.plan.sweepAt + 100);
    a.h.finish();
    expect(a.onImpact).toHaveBeenCalledTimes(1);
    expect(a.onDone).toHaveBeenCalledTimes(1);
    expect(a.f.hooked()).toBe(0);
    expect(a.root.children).toHaveLength(0);
    expect(a.camera.style.transform).toBe('');
    expect(a.attackerEl.style.transform).toBe('');
    expect(a.defenderEl.style.transform).toBe('');
    const b = run({ total: 40, formation: formationOf([40], 40) });
    b.f.tick(b.h.plan.foldAt + 100);
    expect(b.defenderEl.style.transform).toContain('translate('); // trembling in the fold
    b.h.cancel();
    b.f.tick(5000);
    expect(b.onImpact).not.toHaveBeenCalled();
    expect(b.onDone).not.toHaveBeenCalled();
    expect(b.host.querySelector('.hblast')).toBeNull();
    expect(b.camera.style.transform).toBe('');
    expect(b.attackerEl.style.transform).toBe('');
    expect(b.defenderEl.style.transform).toBe('');
    expect(b.root.children).toHaveLength(0);
  });

  it('reduced motion: no Pixi layer, no camera or portrait move, just fades; the blow lands once', () => {
    const { h, f, root, onImpact, camera, host, defenderEl, attackerEl } = run({ reduced: true, total: 40, formation: formationOf([40], 40) });
    expect(root.children).toHaveLength(0);
    expect(h.scene).toBeNull();
    expect(h.geo.crystals).toEqual([]);
    f.tick(h.plan.impactAt + 16);
    expect(onImpact).toHaveBeenCalledTimes(1);
    expect(camera.style.transform).toBe('');
    expect(defenderEl.style.transform).toBe('');
    expect(attackerEl.style.transform).toBe('');
    expect(host.querySelector('.hblast-total-n')!.textContent).toBe('40');
    f.tick(h.plan.endAt);
    expect(f.hooked()).toBe(0);
  });

  it('the safety timer lands the blow if frames never come (a hidden tab)', () => {
    vi.useFakeTimers();
    try {
      const onImpact = vi.fn();
      const h = playHeroPrism({
        formation: formationOf([25], 25), total: 25, attacker: { x: 0, y: 0 }, defender: { x: 800, y: 0 },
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
  const drive = (p: PrismPlan, seed: number) => {
    const g = prismGeometry(p, A, D, 80, C);
    const s = new HeroPrismScene(TEX, COLORS, p, g, C, 1, seed);
    const cues = prismCues(p);
    let t = 0, ci = 0, peak = 0;
    const sprites = (): Sprite[] => s.root.children.flatMap((l) => (l as Container).children).filter((ch): ch is Sprite => ch instanceof Sprite && ch.visible);
    while (t < p.endAt + 2000) {
      t += 16;
      while (ci < cues.length && cues[ci]!.at <= t) {
        const q = cues[ci++]!;
        if (q.kind === 'charge') s.startCharge(A.x, A.y, 80, p.fireAt - p.chargeAt);
        else if (q.kind === 'fire') s.fire(q.i);
        else if (q.kind === 'split') s.split(q.i);
        else if (q.kind === 'arrive') s.arrive(q.i);
        else if (q.kind === 'lock') s.lock();
        else if (q.kind === 'fold') s.fold();
        else if (q.kind === 'impact') s.impact(D.x, D.y, g.dir, 80, { tier: p.tier, k: p.k, burst: p.burst, flashAlpha: 0.8, sparks: p.sparks, lance: p.fold });
      }
      const alive = s.update(16);
      peak = Math.max(peak, s.liveSprites);
      for (const sp of sprites()) {
        expect(Number.isFinite(sp.position.x) && Number.isFinite(sp.position.y) && Number.isFinite(sp.scale.x) && Number.isFinite(sp.scale.y), `t ${t}`).toBe(true);
      }
      if (!alive && t > p.endAt) break;
    }
    return { s, peak };
  };

  it('every tier draws finite geometry every frame, stays in the cap, drains to nothing, and destroy leaves nothing', () => {
    for (const p of [P1, P2, P3, P4]) {
      const { s, peak } = drive(p, 42);
      expect(peak, `tier ${p.tier}`).toBeLessThanOrEqual(MAX_PRISM_SPRITES);
      expect(s.update(16)).toBe(false);
      expect(s.liveBeams).toBe(0);
      s.destroy();
      expect(s.root.destroyed).toBe(true);
    }
  });

  it('clear() hands every persistent beam and crystal back; nothing is left alive', () => {
    const g = prismGeometry(P4, A, D, 80, C);
    const s = new HeroPrismScene(TEX, COLORS, P4, g, C, 1, 9);
    for (let t = 0; t < P4.foldAt + 60; t += 16) s.update(16);
    s.impact(D.x, D.y, g.dir, 80, { tier: 4, k: 1, burst: 2, flashAlpha: 0.8, sparks: 54, lance: true });
    expect(s.liveSprites).toBeGreaterThan(0);
    s.clear();
    expect(s.liveSprites).toBe(0);
    expect(s.update(16)).toBe(false);
    s.destroy();
  });

  it('reduced motion builds no persistent light', () => {
    const r = plan([40], 40, 1600, true);
    const s = new HeroPrismScene(TEX, COLORS, r, prismGeometry(r, A, D, 80, C), C, 1, 1);
    for (let i = 0; i < 40; i++) s.update(16); // the pre-warm hands back
    expect(s.liveSprites).toBe(0);
    s.destroy();
  });
});
