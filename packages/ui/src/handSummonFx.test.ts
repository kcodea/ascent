// @vitest-environment jsdom
/**
 * SUMMONED FROM HAND (R-HANDSUMMON-FX-01; rebuilt 2026-11-30, R-HANDSUMMON-BEAT-01). One read: THIS card in my hand put
 * a minion THERE. The hand card acknowledges (a short lift, it never leaves the hand), one streak of light travels to the
 * slot, and the minion forms there. Pinned here:
 *   1. COMBAT: every body that came out of the hand is matched to its hand card (`fromHandUid`, Rune of the Waking
 *      Reserve). Ordinary summons never are, and the enemy's only on the enemy call.
 *   2. SHOP: the commit that grows `handCopiedThisTurn` pairs that hand card with the new body.
 *   3. THE MOTION: the minion is hidden until the light lands, then forms through one slight overshoot to rest; the
 *      hand card's lift goes up and comes back to exactly 0; the sound rings once, ON the landing; everything is driven
 *      by the FX clock, so a stepped clock gives every frame and `clearHandSummonFx` ends it all at once.
 */
import { describe, expect, it, vi, afterEach } from 'vitest';
import { combatSide, makeRng, simulate, type BoardMinion, type Keyword } from '@game/core';
import { CARD_INDEX, poolFor } from '@game/content';

const fx = vi.hoisted(() => ({ updaters: [] as ((dt: number) => void)[], sounds: [] as (string | undefined)[] }));
vi.mock('./pixiFx', () => ({
  pixiFx: {
    addUpdater: (fn: (dt: number) => void) => { fx.updaters.push(fn); return () => { fx.updaters = fx.updaters.filter((f) => f !== fn); }; },
    mountLayer: () => () => {},
    onRendererReady: () => {},
    ensureUnderSlot: async () => {},
  },
}));
vi.mock('./sfx', () => ({ sfx: { summon: (id?: string) => { fx.sounds.push(id); } } }));
// jsdom paints no canvas: the Pixi scene is pinned headless in handSummonScene.test.ts. Here the DOM side and the clock.
vi.mock('./handSummonTextures', () => ({ handSummonTextures: () => null, handSummonTextureList: () => [] }));

import {
  HAND_SUMMON_MAX_SPEED, ackCurve, ackLengthMs, clearHandSummonFx, combatHandSummonOrigins, handSummonFxLive, landingPop, poseCentre, poseScale, unspentFilter,
  handSummonLaunchAt, handSummonRemainingMs, isHandSummonInFlight, launchHandSummonFlights, setHandSummonSource,
  shopHandSummonFlights,
} from './handSummonFx';
import {
  HAND_SUMMON_DEFAULTS, handSummonBeatMs, handSummonDurationMs, handSummonLandAt, resetHandSummonConfig, setHandSummonValue,
} from './handSummonConfig';

const bm = (cardId: string, over: Partial<BoardMinion> = {}): BoardMinion => {
  const d = CARD_INDEX[cardId]!;
  return { cardId, attack: d.attack, health: d.health, keywords: [...d.keywords], ...over } as unknown as BoardMinion;
};
const foe = (attack: number, health: number): BoardMinion => ({ cardId: 'sandbag', attack, health, keywords: [] } as unknown as BoardMinion);
const handMinion = (uid: string, cardId: string, over: Partial<{ attack: number; health: number; keywords: Keyword[]; golden: boolean }> = {}) => {
  const d = CARD_INDEX[cardId]!;
  return { uid, cardId, attack: d.attack, health: d.health, keywords: [...d.keywords] as Keyword[], golden: false, ...over };
};
const fight = (mine: BoardMinion[], foes: BoardMinion[], hand: ReturnType<typeof handMinion>[], mods: object = {}, seed = 7) =>
  simulate(mine, foes, makeRng(seed), CARD_INDEX,
    combatSide({ tier: 6, tribes: ['undead', 'beast', 'spirit', 'celestial'], questMods: mods, handMinions: hand, poolIds: poolFor('set3').all.map((c) => c.id) }),
    combatSide({ tier: 6 }));

describe('combat: which bodies came out of the hand', () => {
  it('a Spirit hand-summon (Dreamtide Caller\'s Echo) is matched to the card its `fromHandUid` names', () => {
    const hand = [handMinion('h1', 'sp3_kindled', { attack: 9, health: 9 }), handMinion('h2', 'venom')];
    const r = fight([bm('sp3_dreamtide', { attack: 1, health: 1 })], [foe(5, 40)], hand);
    expect(r.events.filter((e) => e.type === 'summon' && e.fromHandUid)).toHaveLength(1);
    expect([...combatHandSummonOrigins(r.events, hand).values()]).toEqual(['h1']);
  });

  it('Griff, after a Rise: matched to the Griff card', () => {
    const hand = [{ uid: 'g', cardId: 'b2_griff', attack: 3, health: 3, keywords: [] as Keyword[], golden: false }];
    const r = fight([bm('b4_eatah', { attack: 4, health: 1 }), bm('sandbag', { attack: 1, health: 900 })], [foe(6, 900)], hand);
    expect([...combatHandSummonOrigins(r.events, hand).values()]).toEqual(['g']);
  });

  it('Rune of the Waking Reserve (card unmarked) is matched to the highest-stat hand card of that id, gilding matched', () => {
    const hand = [
      handMinion('h1', 'u3_poochy', { attack: 4, health: 4, keywords: [] }),
      handMinion('h2', 'u3_poochy', { attack: 3, health: 6, keywords: ['T'], golden: true }),
      handMinion('h3', 'u3_poochy', { attack: 2, health: 2, keywords: [] }),
    ];
    const r = fight([bm('sandbag')], [foe(0, 500)], hand, { runeWakingReserve: true }, 5);
    expect([...combatHandSummonOrigins(r.events, hand).values()]).toEqual(['h2']);
  });

  it('an ordinary summon is never matched, and the enemy\'s only on the enemy call', () => {
    const r = fight([bm('sp3_dreamtide', { attack: 1, health: 1 })], [foe(5, 40)], []);
    expect(combatHandSummonOrigins(r.events, []).size).toBe(0);
    const ev = [{ type: 'summon', side: 'enemy', index: 0, minion: { uid: 'e1', cardId: 'venom' } as never, fromHandUid: 'x' }] as const;
    expect(combatHandSummonOrigins([...ev], []).size).toBe(0);
    expect([...combatHandSummonOrigins([...ev], [], 'enemy').values()]).toEqual(['x']);
  });
});

describe('shop: the commit that grows handCopiedThisTurn', () => {
  const before = { copied: [] as string[], board: [{ uid: 'dc', cardId: 'sp3_dreamtide' }] };
  const hand = [{ uid: 'h', cardId: 'sp3_kindled' }, { uid: 'h2', cardId: 'sp3_kindled' }];
  const after = { copied: ['h'], board: [{ uid: 'dc', cardId: 'sp3_dreamtide' }, { uid: 'b9', cardId: 'sp3_kindled' }] };

  it('pairs the copied hand card with the new body of its id', () => {
    const prevBoard = new Set(before.board.map((c) => c.uid));
    expect(shopHandSummonFlights(before.copied, after.copied, prevBoard, after.board, hand)).toEqual([{ handUid: 'h', boardUid: 'b9', cardId: 'sp3_kindled' }]);
    expect(shopHandSummonFlights(before.copied, after.copied, prevBoard, after.board, hand, new Set(['b9']))).toEqual([]);
    expect(shopHandSummonFlights(after.copied, after.copied, new Set(['dc']), after.board, hand)).toEqual([]);
    expect(shopHandSummonFlights([], [], prevBoard, after.board, hand)).toEqual([]);
  });
});

describe('the timeline and the curves', () => {
  const C = HAND_SUMMON_DEFAULTS;

  it('the landing pop SLAMS: cut in small, up to the peak in two frames, a dip, eased to exactly 1 with no velocity', () => {
    const xs = Array.from({ length: 201 }, (_, i) => landingPop(i / 200, C));
    expect(xs[0]!.scale).toBeCloseTo(C.popFrom, 5);
    expect(xs[0]!.dy).toBeCloseTo(-C.dropPx, 5);
    expect(xs[200]).toEqual({ scale: 1, dy: 0 });
    const peakAt = xs.findIndex((x) => x.scale === Math.max(...xs.map((y) => y.scale)));
    expect(xs[peakAt]!.scale).toBeCloseTo(C.popScale, 2);
    expect((peakAt / 200) * C.settleMs).toBeLessThanOrEqual(40); // about two frames
    expect(Math.min(...xs.slice(peakAt).map((x) => x.scale))).toBeCloseTo(C.popDip, 2);
    expect(Math.abs(xs[200]!.scale - xs[199]!.scale)).toBeLessThan(0.001);
  });

  it('the fire pose rises, HOLDS until the impact, then drops back to exactly 0: it never leaves the hand', () => {
    const land = C.departAt + C.travelMs;
    expect(ackCurve(0, C)).toBe(0);
    expect(ackCurve(C.ackMs, C)).toBeCloseTo(1, 5);
    expect(ackCurve(C.departAt, C), 'still up as the throw leaves').toBeCloseTo(1, 5);
    expect(ackCurve(land - 1, C), 'still up just before the impact').toBeCloseTo(1, 5);
    expect(ackCurve(ackLengthMs(C), C)).toBe(0);
    // the foe's face-down card swells further, settles, holds
    expect(poseScale(C.ackMs, C, true)).toBeCloseTo(C.foeScale, 2);
    expect(poseScale(C.departAt, C, true)).toBeCloseTo(C.foeHold, 2);
    expect(poseScale(ackLengthMs(C), C, true)).toBeCloseTo(1, 5);
  });

  it('unrushed, nothing idle: the throw is ~280 ms, impact under half a second, the beat under a second', () => {
    expect(handSummonLandAt(C)).toBe(C.departAt + C.travelMs);
    expect(C.travelMs).toBeGreaterThanOrEqual(260);
    expect(handSummonLandAt(C)).toBeLessThanOrEqual(500);
    expect(handSummonDurationMs(C)).toBeGreaterThanOrEqual(650);
    expect(handSummonDurationMs(C)).toBeLessThanOrEqual(1000);
    expect(handSummonBeatMs(C), 'no padding: the beat is the effect').toBe(handSummonDurationMs(C));
    expect(handSummonLaunchAt(2)).toBe(2 * C.staggerMs);
  });

  it('the pose centre follows the swell about the transform origin of the card', () => {
    // a 100x140 card scaled 1.1 about its bottom centre rises by 7 px (plus its lift)
    expect(poseCentre(500, 800, 100, 140, '50px 140px', 1, 1.1, 10, 1)).toEqual({ x: 500, y: 800 - 7 - 10 });
    expect(poseCentre(500, 800, 100, 140, '50px 70px', 2, 1.1, 10, -1)).toEqual({ x: 500, y: 820 });
  });

  it('a spent card is held at its unspent look until the impact', () => {
    expect(unspentFilter('grayscale(0.72) brightness(0.82)')).toBe('grayscale(0) brightness(1)');
    expect(unspentFilter('grayscale(0.72) brightness(0.82) drop-shadow(rgba(0, 0, 0, 0.55) 0px 2px 3px)')).toBe('grayscale(0) brightness(1) drop-shadow(rgba(0, 0, 0, 0.55) 0px 2px 3px)');
    expect(unspentFilter('none')).toBeNull();
});
});

describe('the play', () => {
  afterEach(() => {
    clearHandSummonFx(); document.body.innerHTML = ''; vi.restoreAllMocks(); resetHandSummonConfig();
    fx.updaters = []; fx.sounds.length = 0;
  });

  /** A hand card + a board body, with stubbed rects and a recording `animate` (jsdom has no Web Animations). */
  function stage(handUid: string, boardUid: string, x: number) {
    const animated: { el: Element; kf: Keyframe[]; anim: { currentTime: number | null; cancelled: boolean } }[] = [];
    const rects: string[] = [];
    const stubAnim = (el: Element, kf: Keyframe[]): Animation => {
      const rec = { el, kf, anim: { currentTime: null as number | null, cancelled: false } };
      animated.push(rec);
      return {
        pause: () => {}, cancel: () => { rec.anim.cancelled = true; },
        get currentTime() { return rec.anim.currentTime; }, set currentTime(v: number | null) { rec.anim.currentTime = v; },
      } as unknown as Animation;
    };
    let zone = document.querySelector('[data-zone="hand"]');
    if (!zone) { zone = document.createElement('div'); zone.setAttribute('data-zone', 'hand'); document.body.appendChild(zone); }
    const hand = document.createElement('div');
    hand.className = 'card';
    hand.setAttribute('data-uid', handUid);
    zone.appendChild(hand);
    const unit = document.createElement('div');
    unit.className = 'unit summoned';
    unit.setAttribute('data-uid', boardUid);
    const card = document.createElement('div');
    card.className = 'card';
    unit.appendChild(card);
    document.body.appendChild(unit);
    (unit as HTMLElement & { getAnimations: unknown }).getAnimations = () => [];
    for (const [el, r] of [[hand, { left: 300, top: 900, width: 120, height: 160 }], [card, { left: x, top: 400, width: 100, height: 140 }]] as const) {
      el.getBoundingClientRect = () => { rects.push(el === hand ? 'hand' : 'card'); return { ...r, right: r.left + r.width, bottom: r.top + r.height, x: r.left, y: r.top, toJSON() {} } as DOMRect; };
      (el as HTMLElement & { animate: unknown }).animate = (kf: Keyframe[]) => stubAnim(el, kf);
      (el as HTMLElement & { getAnimations: unknown }).getAnimations = () => [];
    }
    return { animated, rects, card, unit, hand };
  }
  const tick = (ms: number): void => { for (let t = 0; t < ms; t += 16) for (const u of [...fx.updaters]) u(16); };

  it('hides the minion until the light lands, lifts the hand card, rings once ON the landing, ends clean', () => {
    const { animated, rects, card, unit, hand } = stage('h1', 'b1', 600);
    launchHandSummonFlights([{ handUid: 'h1', boardUid: 'b1', cardId: 'b2_griff' }], (uid) => (uid === 'b1' ? unit : null));
    expect(rects.sort(), 'each rect read once at launch').toEqual(['card', 'hand']);
    const form = animated.find((a) => a.el === card)!;
    const landShare = handSummonLandAt() / handSummonDurationMs();
    // Hidden (opacity 0) on every keyframe up to the landing, solid and at rest at the end.
    for (const k of form.kf) if ((k.offset as number) < landShare) expect(k.opacity).toBe(0);
    // ...and at FULL strength from the impact on: no cross-fade, no half-transparent frame.
    for (const k of form.kf) if ((k.offset as number) >= landShare) expect(k.opacity).toBe(1);
    expect(form.kf[form.kf.length - 1]).toMatchObject({ opacity: 1 });
    expect(String(form.kf[form.kf.length - 1]!.transform)).toContain('scale(1.0000)');
    for (const k of form.kf) for (const key of Object.keys(k)) expect(['offset', 'opacity', 'transform']).toContain(key);
    // The hand card: an ADDED transform only (its fan stays), up and back.
    const lift = animated.find((a) => a.el === hand && a.kf.some((k) => 'transform' in k))!;
    for (const k of lift.kf) for (const key of Object.keys(k)) expect(['offset', 'transform']).toContain(key);
    expect(String(lift.kf[lift.kf.length - 1]!.transform)).toContain('translateY(0.00px)');
    expect(isHandSummonInFlight('b1')).toBe(true);
    expect(handSummonRemainingMs()).toBeGreaterThan(0);
    tick(handSummonLandAt() - 40);
    expect(fx.sounds, 'nothing rings before the landing').toEqual([]);
    tick(60);
    expect(fx.sounds).toEqual(['b2_griff']);
    tick(2000);
    expect(fx.sounds, 'once').toEqual(['b2_griff']);
    expect(handSummonFxLive()).toBe(0);
    expect(isHandSummonInFlight('b1')).toBe(false);
    expect(form.anim.cancelled, 'the minion is handed back its own look').toBe(true);
  });

  it('a body whose beat already rang the summon sound lands silently', () => {
    const { unit } = stage('h1', 'b1', 600);
    launchHandSummonFlights([{ handUid: 'h1', boardUid: 'b1', cardId: 'x' }], () => unit, { ownSound: () => false });
    tick(1000);
    expect(fx.sounds).toEqual([]);
  });

  it('degrades to the stock summon: no hand card on screen, or a Skip-speed replay, plays nothing', () => {
    const { animated, unit } = stage('h1', 'b1', 600);
    launchHandSummonFlights([{ handUid: 'missing', boardUid: 'b1' }], () => unit);
    launchHandSummonFlights([{ handUid: 'h1', boardUid: 'b1' }], () => unit, { speed: HAND_SUMMON_MAX_SPEED });
    expect(animated).toHaveLength(0);
    expect(handSummonFxLive()).toBe(0);
    expect(handSummonRemainingMs()).toBe(0);
  });

  it('a Skip mid-play ends everything at once: the minion shows, nothing rings later', () => {
    const { animated, card, unit } = stage('h1', 'b1', 600);
    launchHandSummonFlights([{ handUid: 'h1', boardUid: 'b1', cardId: 'x' }], () => unit);
    tick(100);
    clearHandSummonFx();
    expect(animated.every((a) => a.anim.cancelled)).toBe(true);
    expect(animated.find((a) => a.el === card)!.anim.cancelled).toBe(true);
    tick(2000);
    expect(fx.sounds).toEqual([]);
    expect(handSummonFxLive()).toBe(0);
  });

  it('accelerated playback is the same play, faster', () => {
    const { unit } = stage('h1', 'b1', 600);
    launchHandSummonFlights([{ handUid: 'h1', boardUid: 'b1', cardId: 'x' }], () => unit, { speed: 2 });
    tick(handSummonLandAt() / 2 + 20);
    expect(fx.sounds).toEqual(['x']);
  });

  it('two bodies drawn on one frame launch left to right, a stagger apart', () => {
    const a = stage('h1', 'b1', 700);
    const b = stage('h2', 'b2', 300);
    launchHandSummonFlights([{ handUid: 'h1', boardUid: 'b1', cardId: 'right' }, { handUid: 'h2', boardUid: 'b2', cardId: 'left' }], (uid) => (uid === 'b1' ? a.unit : b.unit));
    tick(handSummonLandAt() + 20);
    expect(fx.sounds, 'the left-most body lands first').toEqual(['left']);
    tick(HAND_SUMMON_DEFAULTS.staggerMs);
    expect(fx.sounds).toEqual(['left', 'right']);
  });

  it('the FROM point is a pluggable source per side: an enemy play needs its source registered', () => {
    const { animated, unit } = stage('h1', 'b1', 600);
    const prev = setHandSummonSource('enemy', null);
    launchHandSummonFlights([{ handUid: 'e9', boardUid: 'b1', side: 'enemy' }], () => unit);
    expect(animated, 'no opponent hand: stock summon').toHaveLength(0);
    const anchor = document.createElement('div');
    (anchor as HTMLElement & { animate: unknown }).animate = () => ({ pause: () => {}, cancel: () => {} } as unknown as Animation);
    document.body.appendChild(anchor);
    setHandSummonSource('enemy', () => ({ el: anchor, cx: 100, cy: 80, w: 90, h: 120, rotateDeg: 0 }));
    try {
      launchHandSummonFlights([{ handUid: 'e9', boardUid: 'b1', side: 'enemy' }], () => unit);
      expect(handSummonFxLive()).toBe(1);
    } finally { setHandSummonSource('enemy', prev ?? null); }
  });

  it('the tuner applies LIVE: a value changed between two summons shapes the next one', () => {
    const { animated, card, unit } = stage('h1', 'b1', 600);
    setHandSummonValue('popScale', 1.2);
    launchHandSummonFlights([{ handUid: 'h1', boardUid: 'b1' }], () => unit);
    expect(animated.find((a) => a.el === card)!.kf.some((k) => String(k.transform).includes('scale(1.2000)'))).toBe(true);
  });

  it('the sound can be switched off', () => {
    setHandSummonValue('sound', 0);
    const { unit } = stage('h1', 'b1', 600);
    launchHandSummonFlights([{ handUid: 'h1', boardUid: 'b1', cardId: 'x' }], () => unit);
    tick(1000);
    expect(fx.sounds).toEqual([]);
  });
});
