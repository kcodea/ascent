// @vitest-environment jsdom
/**
 * THE FOLD HERO ATTACK (style `fold`, an Ancient; the attack_fold cosmetic): space creases like paper, as light. Covered:
 * the shared tier thresholds and the four looks (crease snap, two creases, crumple, origami); the tuner values; the pure
 * plan (every look's beats in order, the blow on the last snap / the burst / the snap open, reduced motion, determinism,
 * the Knockout variant); the pure geometry (panes face the middle of the view in both directions, the origami halves
 * toward the target, the caps); the perspective projection; the camera; the runner on the shared clock (the consequence
 * lands exactly ONCE, never on Tier 2's first snap or Tier 4's crush; both directions; slow motion; finish / cancel;
 * every portrait and camera transform restored on every exit; reduced motion; the safety timer); and the headless
 * scene (bounded, nothing persistent left showing, drains, destroy leaves nothing).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Container, Texture } from 'pixi.js';
import { HERO_ATTACK_TIER_THRESHOLDS, tierOf as sharedTierOf } from '../heroAttack/tiers';
import { DEV_HERO_ATTACK_CHOICES } from '../heroBlast/heroAttackStyle';
import { formationOf, leadInOf } from '../heroAttack/formationFixtures';
import {
  FOLD_CAPS, HERO_FOLD_DEFAULTS, HERO_FOLD_RANGES, clampHeroFoldValue, foldCameraAt, foldCues, foldGeo, foldPlan, heroFoldConfigJson,
  origamiSteps, paneProject, sanitizeHeroFoldConfig, type HeroFoldConfig, type HeroFoldNumKey, type Rect,
} from './heroFoldConfig';
import { MAX_FOLD_SPRITES, type HeroFoldTextures } from './heroFoldScene';
import { playHeroFold, type HeroFoldOptions } from './heroFold';
import { SPEC } from '../HeroFoldTuner';

const W = Texture.WHITE;
const TEX: HeroFoldTextures = { glow: W, line: W, taper: W, pane: W, back: W, void: W, facet: W, ring: W, star: W, wash: W };
const C = HERO_FOLD_DEFAULTS;
const plan = (values: number[], total: number, over: { reduced?: boolean; knockout?: boolean; knockoutVariant?: boolean } = {}) =>
  foldPlan({ total, distance: 1600, leadIn: leadInOf(values, !!over.reduced), ...over }, C);
const P1 = plan([2, 1], 3), P2 = plan([3, 3, 2], 8), P3 = plan([4, 4, 4], 12), P4 = plan([6, 6, 6, 6, 6, 5, 5], 40);
const BOX = { x: 0, y: 0, w: 1920, h: 1080 };
const A = { x: 260, y: 860 }, D = { x: 1640, y: 200 };

describe('the tiers and the four looks', () => {
  it('steps up on the shared thresholds; a knockout always plays the origami', () => {
    expect({ tier2At: C.tier2At, tier3At: C.tier3At, tier4At: C.tier4At }).toEqual(HERO_ATTACK_TIER_THRESHOLDS);
    for (let d = 0; d <= 60; d++) expect(plan([d], d).tier, `dmg ${d}`).toBe(sharedTierOf(d));
    expect([P1, P2, P3, P4].map((p) => p.kind)).toEqual(['snap', 'cross', 'crumple', 'origami']);
    expect(plan([3], 3, { knockout: true }).kind).toBe('origami');
  });
});

describe('the tuner values', () => {
  it('every default sits inside its range; colours are #rrggbb; every key has a control; Copy JSON drops the preview keys', () => {
    for (const [k, [min, max, step]] of Object.entries(HERO_FOLD_RANGES)) {
      const v = C[k as HeroFoldNumKey];
      expect(v, k).toBeGreaterThanOrEqual(min);
      expect(v, k).toBeLessThanOrEqual(max);
      expect(step, k).toBeGreaterThan(0);
    }
    for (const k of ['colorCrease', 'colorCore', 'colorEdge', 'colorBack', 'colorVoid', 'colorStar', 'colorPlayer', 'colorFoe'] as const) expect(C[k]).toMatch(/^#[0-9a-f]{6}$/);
    const keys = new Set(SPEC.controls.map((c) => c.key));
    for (const k of Object.keys(C)) expect(keys.has(k as never), k).toBe(true);
    const json = JSON.parse(heroFoldConfigJson(C)) as Record<string, unknown>;
    expect(json.previewDamage).toBeUndefined();
    expect(json.fold1Ms).toBe(C.fold1Ms);
    expect(SPEC.controls.find((c) => c.key === 'attackStyle')?.options).toContain('fold');
    expect(DEV_HERO_ATTACK_CHOICES).toContain('fold');
    const labels = SPEC.actions?.map((a) => a.label) ?? [];
    for (const l of ['▶ Tier 1 (3)', '▶ Tier 2 (8)', '▶ Tier 3 (12)', '▶ Tier 4 (40)', '▶ Foe tier 4 (40)', '▶ Knockout (40)']) expect(labels).toContain(l);
  });

  it('clamps numbers into range; junk falls back to the default; unknown keys drop', () => {
    expect(clampHeroFoldValue('fold1Ms', 99999)).toBe(1000);
    expect(clampHeroFoldValue('stars', -4)).toBe(0);
    expect(clampHeroFoldValue('paneAlpha', 'abc')).toBe(C.paneAlpha);
    expect(clampHeroFoldValue('colorEdge', '#ABCDEF')).toBe('#abcdef');
    expect(clampHeroFoldValue('colorEdge', 'blue')).toBe(C.colorEdge);
    expect(clampHeroFoldValue('nope' as keyof HeroFoldConfig, 1)).toBeUndefined();
    expect(sanitizeHeroFoldConfig({ stars: 999, bogus: 1 }).stars).toBe(120);
    expect(sanitizeHeroFoldConfig('junk')).toEqual(C);
  });
});

describe('the plan', () => {
  it('Tier 1: the crease draws, ONE pane folds over, hangs and snaps back; the blow is the snap', () => {
    expect(P1.creases).toHaveLength(1);
    expect(P1.panes).toHaveLength(1);
    const b = P1.panes[0]!;
    expect(P1.creases[0]!.at).toBe(P1.fireAt);
    expect(b.at).toBeLessThan(P1.creases[0]!.end);
    expect(b.at).toBeLessThan(b.over);
    expect(b.over).toBeLessThan(b.snapAt);
    expect(b.end - b.snapAt).toBe(C.snapMs);
    expect(P1.impactAt).toBe(b.end);
    expect(P1.chargeAt).toBe(leadInOf([2, 1]));
  });

  it('Tier 2: two creases and two panes in turn; the first snap is a tick, the second lands the blow', () => {
    expect(P2.creases).toHaveLength(2);
    expect(P2.panes).toHaveLength(2);
    expect(P2.panes[1]!.at).toBeGreaterThan(P2.panes[0]!.end);
    expect(P2.creases[1]!.at).toBeLessThan(P2.panes[0]!.end);
    expect(P2.hits).toEqual([P2.panes[0]!.end]);
    expect(P2.impactAt).toBe(P2.panes[1]!.end);
    const kinds = foldCues(P2).map((q) => q.kind);
    expect(kinds.filter((k) => k === 'snap')).toHaveLength(1);
    expect(kinds.filter((k) => k === 'impact')).toHaveLength(1);
  });

  it('Tier 3: a crease, the crumple, a hold, and the burst is the blow', () => {
    expect(P3.crumpleAt).toBeGreaterThan(P3.fireAt);
    expect(P3.crumpleEnd - P3.crumpleAt).toBe(C.crumpleMs);
    expect(P3.impactAt).toBe(P3.crumpleEnd + C.crumpleHoldMs);
  });

  it('Tier 4: four folds, each faster; the packet crushes; four snap-open steps; the blow on the last; a slow-mo dip there', () => {
    expect(P4.folds).toHaveLength(4);
    const lens = P4.folds.map((f) => f.end - f.at);
    for (let i = 1; i < 4; i++) expect(lens[i]!).toBeLessThan(lens[i - 1]!);
    for (let i = 1; i < 4; i++) expect(P4.folds[i]!.at).toBe(P4.folds[i - 1]!.end);
    expect(P4.crushAt).toBeGreaterThanOrEqual(P4.folds[3]!.end);
    expect(P4.unfolds).toHaveLength(4);
    expect(P4.unfolds[0]!.at).toBeGreaterThan(P4.crushEnd);
    expect(P4.impactAt).toBe(P4.unfolds[3]!.end);
    expect(P4.hits).toEqual([P4.crushEnd]);
    expect(P4.dip?.at).toBe(P4.impactAt);
    expect(P4.sheetAt).toBeLessThan(P4.folds[0]!.at);
  });

  it('every look escalates: more shake; Tier 1 is the quickest blow and Tier 4 the longest', () => {
    const ps = [P1, P2, P3, P4];
    const wait = ps.map((p) => p.impactAt - p.chargeAt);
    for (let i = 1; i < 4; i++) {
      expect(ps[i]!.shakePx).toBeGreaterThan(ps[i - 1]!.shakePx);
      expect(wait[i]!).toBeGreaterThan(wait[0]!);
      if (i < 3) expect(wait[3]!).toBeGreaterThan(wait[i]!);
    }
    // The showpiece is the longest, but stays in the shipped Ancient range (under three seconds to the blow).
    expect(P4.impactAt - P4.chargeAt).toBeLessThan(3000);
  });

  it('cues are in time order, start with the charge and end with the end; exactly one impact', () => {
    for (const p of [P1, P2, P3, P4]) {
      const q = foldCues(p);
      for (let i = 1; i < q.length; i++) expect(q[i]!.at).toBeGreaterThanOrEqual(q[i - 1]!.at);
      expect(q[0]!.kind).toBe('charge');
      expect(q[q.length - 1]!.kind).toBe('end');
      expect(q.filter((x) => x.kind === 'impact')).toHaveLength(1);
      expect(q.find((x) => x.kind === 'impact')!.at).toBe(p.impactAt);
    }
  });

  it('the Knockout variant: Tier 4 with a bigger shake and a deeper dip', () => {
    const ko = plan([6, 6, 6, 6, 6, 5, 5], 40, { knockout: true, knockoutVariant: true });
    expect(ko.ko).toBe(true);
    expect(ko.shakePx).toBeGreaterThan(P4.shakePx);
    expect(ko.dip!.lo).toBeLessThan(P4.dip!.lo);
    expect(P4.ko).toBe(false);
  });

  it('reduced motion: no beats but the blow, no shake, zoom or dim', () => {
    const r = plan([6, 6, 6, 6, 6, 5, 5], 40, { reduced: true });
    expect(r.reduced).toBe(true);
    expect(r.creases).toEqual([]);
    expect(r.folds).toEqual([]);
    expect([r.shakePx, r.zoom, r.dim]).toEqual([0, 0, 0]);
    expect(foldCues(r).map((q) => q.kind)).toEqual(['impact', 'end']);
  });

  it('is deterministic', () => {
    expect(plan([6, 6, 6, 6, 6, 5, 5], 40)).toEqual(P4);
    expect(foldGeo(P3, A, D, 100, C, BOX, 7, 1)).toEqual(foldGeo(P3, A, D, 100, C, BOX, 7, 1));
  });
});

describe('the geometry', () => {
  it('the crease runs along the blow through the target; the pane lies on the side facing the middle, in BOTH directions', () => {
    for (const [a, d] of [[A, D], [D, A]] as const) {
      const g = foldGeo(P1, a, d, 100, C, BOX, 3, 1);
      const pn = g.panes[0]!;
      expect(pn.p).toEqual(d);
      const mid = { x: BOX.w / 2 - d.x, y: BOX.h / 2 - d.y };
      expect(pn.n.x * mid.x + pn.n.y * mid.y).toBeGreaterThan(0);
      const L = Math.hypot(d.x - a.x, d.y - a.y);
      expect(pn.u.x).toBeCloseTo((d.x - a.x) / L, 6);
      expect(g.stars.length).toBeGreaterThan(0);
    }
  });

  it('Tier 2: two creases crossing at the target at the tuned angle', () => {
    const g = foldGeo(P2, A, D, 100, C, BOX, 3, 1);
    expect(g.creases).toHaveLength(2);
    const [u, v] = [g.creases[0]!.u, g.creases[1]!.u];
    const ang = Math.acos(u.x * v.x + u.y * v.y);
    expect(ang).toBeCloseTo((2 * C.crossDeg * Math.PI) / 180, 5);
    for (const q of g.creases) expect(q.p).toEqual(D);
  });

  it('Tier 3: facets and burst lines within their caps, every facet outside the portrait and inside the crumple', () => {
    const g = foldGeo(P3, A, D, 100, { ...C, burstLines: 99 }, BOX, 3, 1);
    expect(g.facets.length).toBeGreaterThan(20);
    expect(g.facets.length).toBeLessThanOrEqual(FOLD_CAPS.facets);
    expect(g.burst.length).toBeLessThanOrEqual(FOLD_CAPS.burstLines);
    for (const f of g.facets) {
      const r = Math.hypot(f.x - D.x, f.y - D.y);
      expect(r).toBeLessThan(g.crumpleR);
      expect(r).toBeGreaterThan(50);
    }
  });

  it('Tier 4: each fold halves the sheet and keeps the half the target is in; the grid is at the quarters', () => {
    for (const d of [D, A, { x: 960, y: 540 }]) {
      const sheet: Rect = [-60, -60, 1980, 1140];
      const st = origamiSteps(sheet, d);
      expect(st.map((s) => s.axis)).toEqual(['x', 'y', 'x', 'y']);
      for (const s of st) {
        expect(d.x >= s.keep[0] && d.x <= s.keep[2] && d.y >= s.keep[1] && d.y <= s.keep[3]).toBe(true);
        const area = (r: Rect) => (r[2] - r[0]) * (r[3] - r[1]);
        expect(area(s.keep)).toBeCloseTo(area(s.r) / 2, 6);
        expect(area(s.mv)).toBeCloseTo(area(s.r) / 2, 6);
      }
    }
    const g = foldGeo(P4, A, D, 100, C, BOX, 3, 1);
    expect(g.grid).toHaveLength(6);
    expect(g.stars.length).toBe(C.stars);
  });

  it('the perspective: the hinge never moves, the far edge foreshortens through zero and comes toward the eye', () => {
    const pg = { p: { x: 500, y: 500 }, u: { x: 1, y: 0 }, n: { x: 0, y: 1 }, span: 100, depth: 80 };
    const eye = 80 * C.perspective;
    for (const phi of [0, 0.7, 1.57, 2.6, Math.PI]) {
      expect(paneProject(pg, 50, 0, phi, eye)).toEqual({ x: 550, y: 500 });
    }
    expect(paneProject(pg, 0, 80, 0, eye).y).toBeCloseTo(580, 6);
    expect(paneProject(pg, 0, 80, Math.PI / 2, eye).y).toBeCloseTo(500, 6); // edge-on: the pane is a line on its crease
    expect(paneProject(pg, 0, 80, Math.PI, eye).y).toBeCloseTo(420, 6); // flat on the other side
    // Mid-fold the free edge is nearer the eye, so it is LONGER than the hinge.
    const far = paneProject(pg, 100, 80, 1.2, eye).x - paneProject(pg, -100, 80, 1.2, eye).x;
    expect(far).toBeGreaterThan(200);
  });
});

describe('the camera', () => {
  it('pushes in through the ready, punches and shakes on the impact, and rests by the end', () => {
    for (const p of [P1, P2, P3, P4]) {
      const pre = foldCameraAt(p, C, p.fireAt);
      expect(pre.zoom).toBeGreaterThan(1);
      const hit = foldCameraAt(p, C, p.impactAt + 8);
      expect(hit.zoom).toBeGreaterThan(pre.zoom - 0.001);
      const rest = foldCameraAt(p, C, p.endAt);
      expect(rest.zoom).toBeCloseTo(1, 2);
      expect(Math.abs(rest.x) + Math.abs(rest.y)).toBeLessThan(1);
    }
  });
});

/** A manual frame source: the test owns the clock. */
function manualFrames(): { frames: HeroFoldOptions['frames']; tick: (ms: number, step?: number) => void; hooked: () => number } {
  const fns: ((dt: number) => void)[] = [];
  return {
    frames: (fn) => { fns.push(fn); return () => { const i = fns.indexOf(fn); if (i >= 0) fns.splice(i, 1); }; },
    tick: (ms, step = 16) => { for (let t = 0; t < ms; t += step) [...fns].forEach((f) => f(step)); },
    hooked: () => fns.length,
  };
}

function run(over: Partial<HeroFoldOptions> = {}) {
  const f = manualFrames();
  const root = new Container();
  const onImpact = vi.fn();
  const onDone = vi.fn();
  const host = document.createElement('div');
  const camera = document.createElement('div');
  const attackerEl = document.createElement('div');
  const defenderEl = document.createElement('div');
  attackerEl.style.transform = 'scale(1.01)';
  document.body.append(host, camera);
  const total = over.total ?? 9;
  const h = playHeroFold({
    formation: formationOf([total], total),
    total, side: 'player', attacker: A, defender: D, defenderRadius: 90,
    reduced: false, cfg: C, onImpact, onDone, frames: f.frames, textures: TEX, sound: false, safety: false,
    mount: (c) => { root.addChild(c); return () => root.removeChild(c); }, host, camera, attackerEl, defenderEl,
    ...over,
  });
  return { h, f, root, onImpact, onDone, host, camera, attackerEl, defenderEl };
}

describe('the runner (the shared clock)', () => {
  afterEach(() => { document.body.innerHTML = ''; });

  it('every tier, both directions: the blow lands ONCE on the impact beat; the light shows; everything is put back', () => {
    for (const side of ['player', 'opp'] as const) {
      for (const total of [3, 8, 14, 40]) {
        const a = side === 'player' ? A : D, d = side === 'player' ? D : A;
        const r = run({ side, attacker: a, defender: d, total });
        const { h, f, onImpact, onDone, camera, attackerEl, defenderEl, root, host } = r;
        let peak = 0, shown = 0, pinched = false;
        while (h.elapsed() < h.plan.impactAt - 20) {
          f.tick(8, 8);
          peak = Math.max(peak, h.scene!.liveSprites);
          shown = Math.max(shown, h.scene!.shown);
          if (attackerEl.style.transform !== 'scale(1.01)') pinched = true;
        }
        expect(onImpact, `${side} ${total}: not before the impact`).not.toHaveBeenCalled();
        expect(shown, `${side} ${total}: the light shows`).toBeGreaterThan(3);
        expect(pinched, 'the striker pinches').toBe(true);
        f.tick(40, 4);
        expect(onImpact, `${side} ${total}`).toHaveBeenCalledTimes(1);
        expect(camera.style.transform).toContain('scale(');
        while (!h.done) { f.tick(16, 16); peak = Math.max(peak, h.scene?.liveSprites ?? 0); }
        expect(peak).toBeLessThanOrEqual(MAX_FOLD_SPRITES);
        expect(onImpact).toHaveBeenCalledTimes(1);
        expect(onDone).toHaveBeenCalledTimes(1);
        expect(h.scene!.shown, 'nothing persistent left on screen').toBe(0);
        expect(host.querySelector('.hblast')).toBeNull();
        expect(camera.style.transform).toBe('');
        expect(attackerEl.style.transform).toBe('scale(1.01)');
        expect(defenderEl.style.transform).toBe('');
        f.tick(4000, 16);
        expect(f.hooked()).toBe(0);
        expect(root.children).toHaveLength(0);
      }
    }
  });

  it('Tier 2: the first snap is a tick, never the blow; Tier 4: the crush flash is never the blow', () => {
    const two = run({ total: 8 });
    two.f.tick(two.h.plan.panes[0]!.end + 40, 4);
    expect(two.onImpact).not.toHaveBeenCalled();
    two.h.cancel();
    const four = run({ total: 40 });
    four.f.tick(four.h.plan.crushEnd + 30, 4);
    expect(four.onImpact).not.toHaveBeenCalled();
    expect(four.defenderEl.style.transform).toContain('scale(');
    four.h.cancel();
    expect(four.defenderEl.style.transform).toBe('');
  });

  it('Tier 4 draws the dark and the stars while folded, and none of it after the snap open', () => {
    const r = run({ total: 40 });
    r.f.tick(r.h.plan.folds[3]!.end + 20, 4);
    expect(r.h.scene!.shown).toBeGreaterThan(10);
    r.f.tick(r.h.plan.endAt - r.h.elapsed() + 1000, 8);
    expect(r.h.done).toBe(true);
    expect(r.h.scene!.shown).toBe(0);
  });

  it('slow motion stretches real time but the impact is still the same sequence beat', () => {
    const { h, f, onImpact } = run({ speed: 0.25 });
    f.tick(h.plan.impactAt * 4 - 40, 4);
    expect(onImpact).not.toHaveBeenCalled();
    f.tick(60, 4);
    expect(onImpact).toHaveBeenCalledTimes(1);
    h.cancel();
  });

  it('a replay plays the same', () => {
    const a = run({ total: 14 }), b = run({ total: 14 });
    expect(a.h.plan).toEqual(b.h.plan);
    expect(a.h.geo).toEqual(b.h.geo);
    a.h.cancel(); b.h.cancel();
  });

  it('finish() before impact lands the blow once and cleans up; cancel() never lands it and still cleans up', () => {
    const a = run({ total: 40 });
    a.f.tick(a.h.plan.folds[1]!.at);
    a.h.finish();
    expect(a.onImpact).toHaveBeenCalledTimes(1);
    expect(a.onDone).toHaveBeenCalledTimes(1);
    expect(a.f.hooked()).toBe(0);
    expect(a.root.children).toHaveLength(0);
    expect(a.attackerEl.style.transform).toBe('scale(1.01)');
    const b = run({ total: 14 });
    b.f.tick(b.h.plan.crumpleEnd);
    b.h.cancel();
    b.f.tick(5000);
    expect(b.onImpact).not.toHaveBeenCalled();
    expect(b.onDone).not.toHaveBeenCalled();
    expect(b.host.querySelector('.hblast')).toBeNull();
    expect(b.camera.style.transform).toBe('');
    expect(b.attackerEl.style.transform).toBe('scale(1.01)');
    expect(b.defenderEl.style.transform).toBe('');
    expect(b.root.children).toHaveLength(0);
  });

  it('reduced motion: no Pixi layer, no camera or portrait move; the blow lands once', () => {
    const { h, f, root, onImpact, camera, defenderEl, attackerEl } = run({ reduced: true, total: 40 });
    expect(root.children).toHaveLength(0);
    expect(h.scene).toBeNull();
    f.tick(h.plan.impactAt + 16);
    expect(onImpact).toHaveBeenCalledTimes(1);
    expect(camera.style.transform).toBe('');
    expect(defenderEl.style.transform).toBe('');
    expect(attackerEl.style.transform).toBe('scale(1.01)');
    f.tick(h.plan.endAt);
    expect(f.hooked()).toBe(0);
  });

  it('no textures (no 2D canvas): the blow still lands once and the portraits move', () => {
    const { h, f, onImpact, root } = run({ textures: null, total: 40 });
    expect(h.scene).toBeNull();
    expect(root.children).toHaveLength(0);
    f.tick(h.plan.endAt + 500);
    expect(onImpact).toHaveBeenCalledTimes(1);
    expect(h.done).toBe(true);
  });

  it('the safety timer lands the blow if frames never come (a hidden tab)', () => {
    vi.useFakeTimers();
    try {
      const onImpact = vi.fn();
      const h = playHeroFold({
        formation: formationOf([25], 25), total: 25, attacker: { x: 0, y: 0 }, defender: { x: 800, y: 0 },
        cfg: C, reduced: false, onImpact, frames: () => () => {}, textures: TEX, sound: false,
        mount: () => () => {}, host: null, camera: null,
      });
      vi.advanceTimersByTime(h.plan.endAt + 4000);
      expect(onImpact).toHaveBeenCalledTimes(1);
      expect(h.done).toBe(true);
    } finally { vi.useRealTimers(); }
  });
});

describe('the scene (headless Pixi)', () => {
  it('every pane vertex stays finite through a whole Tier 1 and Tier 4 (no NaN edge-on or at the snap)', () => {
    for (const total of [3, 40]) {
      const { h, f } = run({ total });
      while (!h.done) {
        f.tick(8, 8);
        for (const ch of h.scene!.root.children) {
          const walk = (c: Container): void => {
            for (const k of c.children) {
              const v = (k as unknown as { vertices?: Float32Array }).vertices;
              if (v && k.visible) for (const x of v) expect(Number.isFinite(x)).toBe(true);
              if (k instanceof Container) walk(k);
            }
          };
          walk(ch as Container);
        }
      }
      f.tick(4000);
    }
  });

  it('a phone-sized view (844 x 390) plays every tier inside the caps', () => {
    for (const total of [3, 8, 14, 40]) {
      const { h, f, onImpact } = run({ total, attacker: { x: 120, y: 330 }, defender: { x: 720, y: 70 }, defenderRadius: 40, pixiScale: 0.42 });
      f.tick(h.plan.endAt + 200, 8);
      expect(onImpact).toHaveBeenCalledTimes(1);
      expect(h.done).toBe(true);
      f.tick(4000);
    }
  });
});
