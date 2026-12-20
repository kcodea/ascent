// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fx = vi.hoisted(() => ({ ticks: new Set<(dt: number) => void>(), layers: 0, sounds: [] as string[], renderer: {} as object | null, painted: true }));
vi.mock('../pixiFx', () => ({
  pixiFx: {
    get renderer() { return fx.renderer; }, getTimeScale: () => 1, onRendererReady: () => {}, executeStrike: () => {},
    mountLayer: () => { fx.layers++; return () => { fx.layers--; }; },
    addUpdater: (fn: (dt: number) => void) => { fx.ticks.add(fn); return () => { fx.ticks.delete(fn); }; },
  },
}));
vi.mock('../felFire/fireMesh', async (real) => {
  const m = await real<typeof import('../felFire/fireMesh')>();
  class FireLayer { buf = new m.FireBuf(); mesh = {}; commit(): void {} clear(): void { this.buf.reset(); } link(): void {} destroy(): void {} }
  return { ...m, FireLayer };
});
vi.mock('../shardStream/cardCut', () => ({
  levelBox: (c: Element) => c.getBoundingClientRect(), cardCentre: (f: { x: number; y: number }) => f, cardReady: () => fx.painted,
  frameBox: (_: Element, r: DOMRect) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width }), paintCard: () => ({}),
  CutCard: class { mesh = { position: { set(): void {} }, rotation: 0 }; setCard(): void {} drawLit(): void {} clear(): void {} link(): void {} destroy(): void {} },
}));
vi.mock('./cutMesh', () => ({ CardPicture: class { mesh = {}; ready = false; setCard(c: unknown): void { this.ready = !!c; } begin(): void {} add(): void {} commit(): void {} clear(): void { this.ready = false; } link(): void {} destroy(): void {} } }));
vi.mock('../slotFollow', () => ({ followSlot: () => null }));
vi.mock('../sfx', () => {
  const say = (n: string) => () => { fx.sounds.push(n); return { stop: () => { fx.sounds.push(`${n} stopped`); } }; };
  return { sfx: { cleanCutCoil: say('coil'), cleanCutStrike: say('strike'), cleanCutOpen: say('open'), critHit: say('crit'), warmCleanCut: () => {} } };
});
vi.mock('pixi.js', async (real) => ({ ...(await real<typeof import('pixi.js')>()), Container: class { scale = { set() {} }; position = { set() {} }; addChild(): void {} addChildAt(): void {} destroy(): void {} } }));

import gsap from 'gsap';
import { CARD_INDEX } from '@game/content';
import { type BoardMinion, type CombatEvent, makeRng, simulate } from '@game/core';
import { compileMoments, type Moment } from '../choreo/compile';
import { killLiveLunges } from '../choreo/channels/lunge';
import { FireBuf, K } from '../felFire/fireMesh';
import { runCleanCutCues } from './cutCues';
import { brakkaPath, brakkaPose, type CutScene, drawLine, drawOpen, drawUnder, halfPose } from './cutDraw';
import { clearCleanCuts, cleanCutsLive } from './cutFx';
import { BRAKKA_ID, CUT, cutBlow, cutHits, cutterOf, sameBlow } from './cutPlan';
import { CUT_COIL, CUT_OPEN, CUT_STRIKE } from './cutSound';

const tick = (ms: number): void => { for (let t = 0; t < ms; t += 16) for (const fn of [...fx.ticks]) fn(16); };
function card(uid: string, x: number, y: number): HTMLElement {
  const unit = document.createElement('div'), c = document.createElement('div');
  unit.dataset.uid = uid; unit.className = 'unit'; c.className = 'card';
  const r = { left: x - 95, top: y - 115, width: 190, height: 230, right: x + 95, bottom: y + 115, x: x - 95, y: y - 115, toJSON: () => ({}) };
  unit.getBoundingClientRect = c.getBoundingClientRect = () => r;
  unit.appendChild(c); document.body.appendChild(unit);
  return unit;
}
const swing = { start: 0, end: 1, primary: { type: 'attack', attacker: 'b', defender: 'm', swing: 5 }, stepGroups: [[0]], kind: 'attackExchange' } as unknown as Moment;
const cut = (el: Element): boolean => el.hasAttribute('data-cut');

beforeEach(() => { vi.useFakeTimers(); fx.sounds.length = 0; fx.renderer = {}; fx.painted = true; });
afterEach(() => { clearCleanCuts(); killLiveLunges(); fx.ticks.clear(); document.body.innerHTML = ''; vi.useRealTimers(); });

describe('who is cut comes from the fight\'s own events (R-BRAKKA-CUT-01)', () => {
  const foe = (health: number, keywords: string[] = [], attack = 0): BoardMinion => ({ cardId: 'stray', attack, health, keywords }) as unknown as BoardMinion;
  const fight = (foes: BoardMinion[], hp = 60): { events: CombatEvent[]; moments: Moment[]; at: number; hits: ReturnType<typeof cutHits>; me: string } => {
    const { events } = simulate([{ cardId: BRAKKA_ID, attack: 5, health: hp, keywords: ['C'] } as unknown as BoardMinion], foes, makeRng(3), CARD_INDEX);
    const moments = compileMoments(events), me = 'm0', at = moments.findIndex((m) => m.primary.type === 'attack' && m.primary.attacker === me);
    const blow = cutBlow(moments, at + 1, events, me, (moments[at]!.primary as { defender: string }).defender);
    return { events, moments, at, me, hits: blow ? cutHits(events, blow.start, blow.end, me) : [] };
  };
  it('three, two at the edge, and one alone', () => {
    expect(fight([foe(30), foe(30, ['T']), foe(30)]).hits).toHaveLength(3);
    expect(fight([foe(30, ['T']), foe(30), foe(30)]).hits).toHaveLength(2);
    expect(fight([foe(30)]).hits).toHaveLength(1);
  });
  it('the dead and the Warded are told apart, and Brakka\'s own wound is not a cut', () => {
    const { hits } = fight([foe(2), foe(30, ['T', 'DS']), foe(30)]);
    expect(hits.map((h) => [h.ward, h.dies]).sort()).toEqual([[false, false], [false, true], [true, false]]);
    const back = fight([foe(30, ['T'], 3)]), { start, end } = back.moments[back.at + 1]!;
    expect(back.events.slice(start, end).some((e) => e.type === 'dmg' && e.target === back.me)).toBe(true);
    expect(back.hits.map((h) => h.uid)).not.toContain(back.me);
  });
  it('a Ward on the left one splits the blow in the log: it still lands as one', () => {
    const { hits, moments, events, at, me } = fight([foe(30, ['DS']), foe(30, ['T', 'DS']), foe(30)]);
    expect(hits.map((h) => h.ward).sort()).toEqual([false, true, true]);
    expect(sameBlow(moments[at + 1], moments[at + 2], events)).toBe(true);
    const ids = new Map([[me, BRAKKA_ID]]);
    expect([cutterOf(moments, at + 1, events, ids), cutterOf(moments, at + 2, events, ids), cutterOf(moments, at + 3, events, ids)]).toEqual([me, me, null]);
  });
  it('is Brakka\'s alone: another attacker with Cleave is never the cutter', () => {
    const { moments, events, at, me } = fight([foe(30), foe(30, ['T']), foe(30)]);
    expect(cutterOf(moments, at + 1, events, new Map([[me, 'stray']]))).toBeNull();
  });
});

describe('the picture', () => {
  const scene = (dx: number, dy: number): CutScene => ({ S: { x: 0, y: 0 }, C: { x: dx, y: dy }, u: dy < 0 ? 1 : -1, row: [{ x: dx - 200, y: dy }, { x: dx, y: dy }, { x: dx + 200, y: dy }] });
  it('Brakka reaches the middle one without covering it or the ones beside it, from any slot and either side, and is home at the end', () => {
    for (const dx of [-900, -400, 0, 200, 900]) for (const dy of [-330, 330]) {
      const hit = brakkaPath(CUT.bump + 5, scene(dx, dy));
      expect(Math.abs(hit.x - dx)).toBeLessThan(63);
      expect(Math.abs(dy - hit.y)).toBeGreaterThan(125);
      expect(Math.abs(dy - hit.y)).toBeLessThan(200);
      for (const side of [-200, 200]) expect(Math.hypot((dx + side - hit.x) / 180, (dy - hit.y) / 216), `clear of the one beside it, from ${dx}`).toBeGreaterThan(0.85);
      const home = brakkaPose(CUT.free, scene(dx, dy));
      expect(Math.hypot(home.x, home.y)).toBeLessThan(0.01);
      expect([home.s, Math.abs(home.rot) < 0.002]).toEqual([1, true]);
    }
  });
  it('the whole swing is aimed at the middle of the one it strikes: straight back from it, then straight at it (owner 2026-12-19)', () => {
    for (const dx of [-900, -400, -200, 0, 200, 400, 900]) for (const dy of [-330, 330]) {
      const sc = scene(dx, dy), back = brakkaPath(CUT.wound, sc), L = Math.hypot(dx, dy);
      const off = (x: number, y: number): number => Math.abs(x * dy - y * dx) / L; // px to the side of the line to its middle
      expect(back.x * dx + back.y * dy, 'winds up away from it').toBeLessThan(0);
      expect(off(back.x, back.y)).toBeLessThan(2);
      for (let t = CUT.hold; t <= CUT.kick + 85; t += 5) { const p = brakkaPath(t, sc); expect(off(p.x, p.y), `${dx},${dy} at ${t}`).toBeLessThan(30); }
    }
  });
  it('winds up, stands still for a breath, then lunges: quick, but one smooth line the eye can follow, never a warp (owner 2026-12-19)', () => {
    for (const dx of [-900, 0, 900]) for (const dy of [-330, 330]) {
      const sc = scene(dx, dy), far = Math.hypot(dx, dy), frame = 1000 / 60;
      let was = brakkaPath(CUT.hold, sc);
      const still = brakkaPath(CUT.wound, sc);
      for (let t = CUT.wound; t <= CUT.hold; t += 10) { const p = brakkaPath(t, sc); expect(Math.hypot(p.x - still.x, p.y - still.y), `still at ${t}`).toBeLessThan(3); }
      const from = Math.hypot(dx - was.x, dy - was.y);
      let left = from, last = 0;
      for (let t = CUT.hold + frame; t < CUT.bump + 5; t += frame) {
        const p = brakkaPath(t, sc), now = Math.hypot(dx - p.x, dy - p.y);
        expect(Math.hypot(p.x - was.x, p.y - was.y), `one frame at ${Math.round(t)}`).toBeLessThan(far * 0.16 + 18);
        expect(now, `never away from the target, at ${Math.round(t)}`).toBeLessThan(left + 3);
        const step = Math.hypot(p.x - was.x, p.y - was.y);
        if (t > CUT.kick + frame && t < CUT.bump - frame) expect(step, `never slows on the way, at ${Math.round(t)}`).toBeGreaterThan(last * 0.95);
        last = step; left = now; was = p;
      }
    }
    expect(CUT.hold - CUT.wound).toBeGreaterThanOrEqual(100);
    expect(CUT.bump - CUT.kick).toBeGreaterThanOrEqual(150);
    expect(CUT.bump - CUT.kick).toBeLessThanOrEqual(200);
  });
  it('a survivor\'s halves open as the cut does and are one card again when it shuts; a dying one\'s never close', () => {
    const gap = (t: number, gone: number | null): number => Math.hypot(halfPose(t, 1, 1, gone).x - halfPose(t, -1, 1, gone).x, halfPose(t, 1, 1, gone).y - halfPose(t, -1, 1, gone).y);
    expect(gap(CUT.open, null)).toBeLessThan(0.01);
    expect(gap(CUT.openBy, null)).toBeGreaterThan(70);
    expect(gap(CUT.close, null)).toBeGreaterThan(70);
    expect(gap(CUT.shut, null)).toBeLessThan(0.01);
    expect(gap(CUT.shut, 0.5)).toBeGreaterThan(gap(CUT.openBy, null));
    expect(halfPose(CUT.shut, 1, 1, 1).alpha).toBe(0);
  });
  it('draws nothing dark, at any moment (R-FX-NO-DARKEN-01), and nothing at all once it is over', () => {
    const sc = scene(100, -330), under = new FireBuf(), over = new FireBuf();
    const draw = (t: number, gone: number | null): void => {
      under.reset(); over.reset();
      drawUnder(under, t, sc); drawLine(over, t, sc);
      sc.row.forEach((c, i) => drawOpen(under, over, t, c, i, 1, gone));
    };
    const dark = new Set<number>([K.DARK, K.SMOKE]);
    for (let t = 0; t < CUT.end; t += 10) for (const gone of [null, 0.5]) {
      draw(t, gone);
      for (const b of [under, over]) for (let i = 0; i < b.n; i++) expect(dark.has(Math.round(b.v[i * 20 + 4]!))).toBe(false);
    }
    draw(CUT.end + 40, null);
    let left = 0;
    for (const b of [under, over]) for (let i = 0; i < b.n; i++) left += b.v[i * 20 + 6]!;
    expect(left).toBeLessThan(0.02);
  });
});

describe('its sound', () => {
  const all = [...CUT_COIL, ...CUT_STRIKE.map(([at, ...c]) => [CUT.kick + at, ...c] as const), ...CUT_OPEN.map(([at, ...c]) => [CUT.open + at, ...c] as const)];
  it('stays level with the game\'s other special effects: the levels as measured (owner 2026-12-19)', () => {
    expect([CUT_COIL, CUT_STRIKE, CUT_OPEN].map((part) => part.map((c) => c[2]))).toEqual([[0.34], [0.22, 0.076, 0.452, 0.12, 0.296, 0.212], [0.128, 0.084]]);
  });
  it('is the slice and, as Brakka reaches them, the axe\'s heavy blow (owner 2026-12-20)', () => {
    expect(all.find((c) => c[1] === 'fx/execute-slice')?.slice(0, 3)).toEqual([CUT.kick - 38, 'fx/execute-slice', 0.22]);
    // Each clip's own loudest moment (seconds in) lands on the bump.
    for (const [clip, peak] of [['fx/wrestle-bigslam', 0.02], ['fx/combo-punch', 0.01]] as const) {
      const c = all.find((x) => x[1] === clip)!;
      expect(Math.abs(c[0] + (peak / c[3]) * 1000 - CUT.bump), clip).toBeLessThan(2);
    }
  });
  it('ends with no metal clang: nothing starts after the cards let go (owner 2026-12-20)', () => {
    for (const c of all) expect(c[0], c[1]).toBeLessThan(CUT.open + 10);
    expect(all.map((c) => c[1])).not.toContain('equipclang');
  });
});

describe('playing it in place of the lunge', () => {
  const setup = (over: Partial<Parameters<typeof runCleanCutCues>[5]> = {}, hits = [{ uid: 'l', ward: true, dies: false }, { uid: 'm', ward: false, dies: false }, { uid: 'r', ward: false, dies: true }]) => {
    const els: Record<string, HTMLElement> = { b: card('b', 400, 800), l: card('l', 200, 470), m: card('m', 400, 470), r: card('r', 600, 470) };
    const advance = vi.fn();
    const tl = runCleanCutCues(swing, els.b!, els.m!, hits, (u) => els[u] ?? null, { combatSpeed: 1, advance, ...over })!;
    tl.pause();
    tick(200); // every card copied
    return { els: els as Record<'b' | 'l' | 'm' | 'r', HTMLElement>, advance, tl, to: (ms: number) => { tl.time(ms / 1000); } };
  };
  it('the fight moves on once, as the cards let go, with the Wards and a critical strike', () => {
    const onImpactAuras = vi.fn(), { advance, to, els } = setup({ onImpactAuras });
    to(CUT.open - 5);
    expect(advance).not.toHaveBeenCalled();
    expect([cut(els.l), cut(els.m), cut(els.r)]).toEqual([false, false, false]);
    to(CUT.open + 5);
    expect([advance.mock.calls.length, onImpactAuras.mock.calls.length]).toEqual([1, 1]);
    expect([cut(els.l), cut(els.m), cut(els.r)], 'a Warded one is never cut').toEqual([false, true, true]);
    to(CUT.end);
    expect(advance).toHaveBeenCalledTimes(1);
    expect(els.b.style.transform).toBe('');
  });
  it('a survivor is whole again as the cut shuts; a dying one never closes, and goes with its own death', () => {
    const { to, els } = setup();
    to(CUT.open + 1);
    els.r.classList.add('dying');
    tick(CUT.shut - CUT.open + 20);
    expect([cut(els.m), cut(els.r)]).toEqual([false, true]);
    els.r.remove();
    tick(400);
    expect([cut(els.r), cleanCutsLive(), fx.layers]).toEqual([false, 0, 0]);
  });
  it('skipping or stopping midway leaves every card whole and nothing behind', () => {
    for (const ms of [150, CUT.lineFrom + 35, CUT.open + 40]) {
      const { to, els } = setup();
      to(ms);
      clearCleanCuts();
      expect([cut(els.m), cut(els.r), cleanCutsLive(), fx.layers, els.b.style.transform]).toEqual([false, false, 0, 0, '']);
      document.body.innerHTML = '';
    }
    expect(fx.sounds.some((s) => s.endsWith('stopped'))).toBe(true);
  });
  it('waits coiled for a Rally, and longer for a buff; a parked swing waits until it is told', () => {
    const at = (o: Parameters<typeof setup>[0]): number => { const s = setup(o); let t = 0; while (!s.advance.mock.calls.length && t < 4000) s.to(t += 10); clearCleanCuts(); document.body.innerHTML = ''; return t; };
    const plain = at({}), rally = at({ onRallyPulse: () => {} }), buffed = at({ onRallyPulse: () => {}, onWindupBuffs: () => {} });
    expect(plain).toBe(CUT.open);
    expect(rally).toBe(CUT.open + 440);
    expect(buffed).toBeGreaterThan(rally);
    const held = vi.fn(), struck = vi.fn(), { tl, advance } = setup({ holdAfterWindup: true, onWindupHeld: held, onParkedContact: struck });
    tl.play();
    for (let i = 0, c = gsap.globalTimeline.time(); i < 60 && !held.mock.calls.length; i++) gsap.updateRoot(c += 0.016);
    expect([held.mock.calls.length, tl.paused(), struck.mock.calls.length]).toEqual([1, true, 0]);
    tl.time(tl.duration());
    expect([struck.mock.calls.length, advance.mock.calls.length]).toEqual([1, 0]);
  });
  it('with nothing to draw on, or far past normal speed, the swing still lands and no card is hidden', () => {
    for (const setupBad of [() => { fx.renderer = null; return {}; }, () => { fx.renderer = {}; return { combatSpeed: 20 }; }, () => { fx.painted = false; return {}; }]) {
      const { advance, to, els } = setup(setupBad());
      to(CUT.end);
      expect([advance.mock.calls.length, cut(els.m), cut(els.r)]).toEqual([1, false, false]);
      clearCleanCuts(); document.body.innerHTML = '';
    }
  });
});
