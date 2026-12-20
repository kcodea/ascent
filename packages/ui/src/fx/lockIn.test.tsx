// @vitest-environment jsdom
/** R-MILESTONE-LOCKIN-01: a stat medallion that reaches a milestone flies, in every phase, when the SHOWN number gets there. */
import { readFileSync } from 'node:fs';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ tick: null as ((dt: number) => void) | null, held: false, plays: [] as Array<{ def: string; opts: Record<string, unknown>; stopped: boolean }>, sounds: [] as number[] }));
vi.mock('../pixiFx', async (orig) => {
  const real = await orig<typeof import('../pixiFx')>();
  real.pixiFx.addUpdater = (fn: (dt: number) => void) => { h.tick = fn; return () => { h.tick = null; }; };
  return real;
});
vi.mock('./playDef', async (orig) => ({
  ...(await orig<typeof import('./playDef')>()),
  canPlayDefs: () => true,
  playDef: (def: string, _a: unknown, opts: Record<string, unknown>) => { const p = { def, opts, stopped: false }; h.plays.push(p); return () => { p.stopped = true; }; },
}));
vi.mock('../combatHold', async (orig) => ({ ...(await orig<typeof import('../combatHold')>()), combatHeld: () => h.held }));

import { tierOf, wornTier } from '../choreo/statMilestones';
import { sfx } from '../sfx';
import { FLOATS_PER_VERTEX, LandHoQuads } from './landHoDraw';
import { lockInPalette, writeLockIn, type LockInShot } from './lockInDraw';
import { LOCK_IN_END_MS, LOCK_MS, SLAP_MS, liftFor, lockInPose, partAngles, partOut } from './lockInPose';
import { fireStatMilestone } from './statMilestone';
import { groundMedallions } from './milestoneCoin';
import { stepHolds } from './statHold';

const rect = { left: 100, top: 100, width: 60, height: 60, right: 160, bottom: 160, x: 100, y: 100, toJSON: () => ({}) } as DOMRect;
function badgeOn(card?: HTMLElement): HTMLElement {
  const c = card ?? document.body.appendChild(Object.assign(document.createElement('div'), { className: 'card' }));
  c.getBoundingClientRect = () => rect;
  const b = c.appendChild(Object.assign(document.createElement('span'), { className: 'badge atk up' }));
  b.getBoundingClientRect = () => rect;
  b.appendChild(Object.assign(document.createElement('span'), { className: 'value', textContent: '150' }));
  return b;
}
const fly = (badge: HTMLElement, over: Partial<Parameters<typeof fireStatMilestone>[0]> = {}): void =>
  fireStatMilestone({ cardId: null, stat: 'attack', badge, tier: 3, from: 2, fromText: '149', speed: 1, ...over });
const run = (ms: number): void => { for (let t = 0; t < ms && h.tick; t += 8) h.tick(8); };

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
beforeEach(() => {
  h.held = false; h.plays = []; h.sounds = [];
  vi.spyOn(sfx, 'runeSelectImplosion').mockImplementation((v?: number) => { h.sounds.push(v ?? 1); });
});
afterEach(() => { groundMedallions(); document.body.innerHTML = ''; vi.restoreAllMocks(); });

describe('the motion', () => {
  it('starts and ends at rest in its seat, on the right version', () => {
    const lift = liftFor(1, false);
    expect(lockInPose(0, -1, lift)).toMatchObject({ z: 0, s: 1, ox: 0, oy: 0, face: 'old' });
    const end = lockInPose(LOCK_IN_END_MS - 1, -1, lift);
    expect(end.face).toBe('new');
    expect(Math.abs(end.s - 1)).toBeLessThan(0.01);
    expect([end.th, end.ox, end.oy]).toEqual([0, 0, 0]);
  });
  it('swaps version only when it is edge-on, shows a bare ring until the parts lock, and is whole after', () => {
    for (let t = 1; t < LOCK_IN_END_MS; t++) {
      const a = lockInPose(t - 1, 1, liftFor(1, false));
      const b = lockInPose(t, 1, liftFor(1, false));
      if (a.face !== b.face) expect(Math.abs(b.th)).toBeGreaterThan(1.3);
      expect(b.bare).toBe(b.face === 'new' && t < LOCK_MS);
    }
  });
  it('lands at its own size with one quick, smooth bounce: no jump in size, and still within 150 ms', () => {
    for (const lift of [liftFor(1, false), liftFor(7, false), liftFor(7, true)]) {
      for (let t = SLAP_MS - 1; t < LOCK_IN_END_MS; t++) {
        const s = lockInPose(t, -1, lift).s;
        if (t >= SLAP_MS) expect(Math.abs(s - lockInPose(t - 1, -1, lift).s)).toBeLessThan(0.05);
        expect(s).toBeGreaterThan(0.9);
        if (t > SLAP_MS + 150) expect(Math.abs(s - 1)).toBeLessThan(0.01);
      }
    }
  });
  it('lifts less when a row goes, and less again with both stats', () => {
    expect(liftFor(1, false).big).toBeGreaterThan(liftFor(5, false).big);
    expect(liftFor(5, false).big).toBeGreaterThan(liftFor(5, true).big);
  });
  it('every milestone above silver 50 has parts that arrive exactly on the lock', () => {
    for (const stat of ['attack', 'health'] as const) for (let tier = 2; tier <= 6; tier++) {
      expect(partAngles(stat, tier).length).toBeGreaterThanOrEqual(2);
      partAngles(stat, tier).forEach((_, i) => expect(partOut(LOCK_MS, i)).toBe(0));
    }
  });
});

describe('the light', () => {
  const shot = (tier: number): LockInShot => ({ t: 0, x: 300, y: 300, k: 1, stat: 'attack', tier, ...liftFor(1, false) });
  it('is finite, drawn on both halves, in the medallion\'s own colour, and gone at the end', () => {
    expect(new Set([2, 3, 4, 5, 6].map(lockInPalette)).size).toBe(5);
    for (let tier = 2; tier <= 6; tier++) {
      const q = new LandHoQuads();
      for (const half of ['under', 'over'] as const) {
        let most = 0;
        for (let t = 0; t < LOCK_IN_END_MS; t += 10) {
          writeLockIn(q, half, t, shot(tier));
          most = Math.max(most, q.quads);
          for (let v = 0; v < q.quads * 4; v++) {
            expect(Math.floor(q.data[v * FLOATS_PER_VERTEX + 4]! / 8)).toBe(lockInPalette(tier));
          }
        }
        expect(most).toBeGreaterThan(0);
        writeLockIn(q, half, LOCK_IN_END_MS, shot(tier));
        expect(q.quads).toBe(0);
      }
    }
  });
});

describe('the frame follows the number the player sees', () => {
  it('keeps the old frame while the number is withheld, then jumps straight to the last milestone', () => {
    const last = tierOf('attack', 620);
    expect(wornTier('attack', 38, last, 1)).toBe(1);
    expect(wornTier('attack', 49, last, 1)).toBe(1);
    expect(wornTier('attack', 50, last, 1)).toBe(last);
    expect(wornTier('attack', 400, last, last)).toBe(last);
  });
  it('a loss drops the frame at once', () => { expect(wornTier('health', 40, 1, 3)).toBe(1); });
});

describe('the flight', () => {
  it('hides the badge, flies the bound def, sounds on the lock, and always gives the badge back', () => {
    const b = badgeOn();
    fly(b);
    expect(b.hasAttribute('data-ms-fly')).toBe(true);
    run(LOCK_MS + 20);
    expect(h.plays.map((p) => p.def)).toEqual(['milestone-lock-in']);
    expect(h.sounds).toHaveLength(1);
    run(LOCK_IN_END_MS);
    expect(b.hasAttribute('data-ms-fly')).toBe(false);
    expect(document.querySelectorAll('.mscoin')).toHaveLength(0);
    expect(h.plays[0]!.stopped).toBe(true);
    expect(h.tick).toBeNull();
  });
  it('is the size of the medallion it stands in for, whatever the width of the number pill under the art', () => {
    const b = badgeOn();
    Object.defineProperty(b, 'offsetWidth', { value: 43 });
    fly(b);
    run(16);
    expect(document.querySelector<HTMLElement>('.mscoin')!.style.transform).toMatch(/scale\((0\.39\d\d|0\.3[6-9]\d*|0\.4|0\.40\d\d)\)/);
  });
  it('lands as an exact copy of the resting badge, glow and all, so nothing changes when the real one is back', () => {
    const b = badgeOn();
    b.prepend(Object.assign(document.createElement('span'), { className: 'msglow' }));
    b.querySelector('.value')!.before(Object.assign(document.createElement('img'), { className: 'msframe' }));
    fly(b);
    run(SLAP_MS - 20);
    expect(document.querySelector('.mscoin-seat')).toBeNull();
    run(32);
    const seat = document.querySelector<HTMLElement>('.mscoin-seat')!;
    expect(document.querySelector('.mscoin'), 'the flying copy is gone on the slap').toBeNull();
    expect(seat.querySelector('.msglow'), 'the glow comes on with the slap').not.toBeNull();
    expect(seat.hasAttribute('data-ms-fly')).toBe(false);
    run(340);
    expect(seat.style.transform, 'at rest it is its own size, on whole pixels').toBe('translate(100px, 100px)');
    expect([seat.style.left, seat.style.top]).toEqual(['0px', '0px']);
    expect(seat.querySelector<HTMLElement>('.mscoin-hot')!.style.display).toBe('none');
    run(LOCK_IN_END_MS);
    expect(document.querySelector('.mscoin-seat')).toBeNull();
    expect(b.hasAttribute('data-ms-fly')).toBe(false);
  });
  it('a row sounds once: one lock, one slap', () => {
    for (let i = 0; i < 5; i++) fly(badgeOn());
    run(LOCK_IN_END_MS + 400);
    expect(h.plays).toHaveLength(5);
    expect(h.plays.filter((p) => !p.opts.muteSound)).toHaveLength(1);
    expect(h.sounds).toHaveLength(1);
  });
  it('runs at the fight\'s speed', () => {
    const b = badgeOn();
    fly(b, { speed: 3 });
    run(LOCK_IN_END_MS / 3 + 16);
    expect(b.hasAttribute('data-ms-fly')).toBe(false);
    expect(h.plays[0]!.opts.speed).toBe(3);
  });
  it.each([
    ['the minion is sold', (b: HTMLElement) => b.closest('.card')!.remove()],
    ['the fight is cut off', () => { h.held = true; }],
  ])('lands at once when %s', (_n, how) => {
    const b = badgeOn();
    fly(b);
    run(SLAP_MS / 2);
    how(b);
    run(8);
    expect(b.hasAttribute('data-ms-fly')).toBe(false);
    expect(document.querySelectorAll('.mscoin')).toHaveLength(0);
    expect(h.plays.every((p) => p.stopped)).toBe(true);
  });
});

describe('a minion picked up, played or moved mid-flight', () => {
  const zone = (): HTMLElement => { const z = document.body.appendChild(document.createElement('div')); z.dataset.zone = 'warband'; return z; };
  const cardIn = (parent: HTMLElement): { card: HTMLElement; badge: HTMLElement } => {
    const card = parent.appendChild(Object.assign(document.createElement('div'), { className: 'card' }));
    card.dataset.uid = 'm1';
    return { card, badge: badgeOn(card) };
  };
  it('carries on, on the card in the player\'s hand and then on the card where it is put down', () => {
    const z = zone();
    const row = cardIn(z);
    fly(row.badge);
    run(100);
    const coin = document.querySelector('.mscoin')!;
    row.card.classList.add('dragsrc');
    const drag = document.body.appendChild(Object.assign(document.createElement('div'), { className: 'dragcard' }));
    const inHand = cardIn(drag);
    run(50);
    expect(row.badge.hasAttribute('data-ms-fly')).toBe(false);
    expect(inHand.badge.hasAttribute('data-ms-fly')).toBe(true);
    expect(document.querySelector('.mscoins')!.classList.contains('lifted')).toBe(true);
    drag.remove();
    row.card.remove();
    const put = cardIn(z);
    run(50);
    expect(put.badge.hasAttribute('data-ms-fly')).toBe(true);
    expect(document.querySelector('.mscoin'), 'the same flight, not a new one').toBe(coin);
    expect(document.querySelector('.mscoins')!.classList.contains('lifted')).toBe(false);
    run(LOCK_IN_END_MS);
    expect(put.badge.hasAttribute('data-ms-fly')).toBe(false);
    expect(h.plays).toHaveLength(1);
    expect(h.sounds).toHaveLength(1);
  });
  it('sold from the hand of the player, it goes with the minion', () => {
    const row = cardIn(zone());
    fly(row.badge);
    run(100);
    row.card.remove();
    run(8);
    expect(document.querySelectorAll('.mscoin')).toHaveLength(0);
    expect(h.plays[0]!.stopped).toBe(true);
  });
  it('hides the badge in a way a cloned ghost of the card does not copy', () => {
    const css = readFileSync('packages/ui/src/styles.css', 'utf8');
    expect(css).not.toMatch(/\[data-ms-fly\]/);
  });
});

describe('on a real card', () => {
  it('flies in the Shop and in a fight on either side, never on arrival, and once per milestone', async () => {
    const { Card } = await import('../Card');
    const { CARD_INDEX } = await import('@game/content');
    const def = Object.values(CARD_INDEX).find((c) => c.tribe === 'beast' && c.health > 0)!;
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(rect);
    const view = (attack: number, props: Record<string, unknown>): JSX.Element => <Card card={{ ...def, cardId: def.id, attack, health: 10 } as never} {...(props as object)} />;
    /** Let the number finish rolling onto the badge. */
    const settle = (): Promise<void> => act(async () => { for (let i = 0; i < 12; i++) { await new Promise((x) => setTimeout(x, 60)); stepHolds(); } });
    for (const props of [{ uid: 'shop' }, { uid: 'mine', autoRoll: false, onBoard: true, own: true }, { uid: 'foe', autoRoll: false, onBoard: true, own: false }]) {
      h.plays = [];
      const box = document.body.appendChild(document.createElement('div'));
      const r = createRoot(box);
      await act(async () => { r.render(view(49, props)); });
      const badge = box.querySelector('.badge.atk')!;
      await act(async () => { await new Promise((x) => setTimeout(x, 20)); });
      expect(badge.hasAttribute('data-ms-fly')).toBe(false);
      await act(async () => { r.render(view(620, props)); });
      await settle();
      run(LOCK_IN_END_MS + 100);
      expect(h.plays, JSON.stringify(props)).toHaveLength(1);
      expect(badge.getAttribute('data-milestone')).toBe(String(tierOf('attack', 620)));
      await act(async () => { r.render(view(30, props)); });
      await settle();
      await act(async () => { r.render(view(620, props)); });
      await settle();
      run(LOCK_IN_END_MS + 100);
      expect(h.plays, 'knocked down and back up: no second flight').toHaveLength(1);
      await act(async () => r.unmount());
    }
  }, 30000);
  it('on offer in the Shop it never flies: the medallion swaps at once, with the number', async () => {
    const { Card } = await import('../Card');
    const { CARD_INDEX } = await import('@game/content');
    const def = Object.values(CARD_INDEX).find((c) => c.tribe === 'beast' && c.health > 0)!;
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(rect);
    const view = (attack: number, health: number): JSX.Element => <Card offer uid="offer" card={{ ...def, cardId: def.id, attack, health } as never} />;
    h.plays = []; h.sounds = [];
    const box = document.body.appendChild(document.createElement('div'));
    const r = createRoot(box);
    await act(async () => { r.render(view(49, 149)); });
    await act(async () => { await new Promise((x) => setTimeout(x, 20)); });
    await act(async () => { r.render(view(152, 620)); });
    await act(async () => { for (let i = 0; i < 12; i++) { await new Promise((x) => setTimeout(x, 60)); stepHolds(); } });
    run(LOCK_IN_END_MS + 100);
    const [atk, hp] = [box.querySelector('.badge.atk')!, box.querySelector('.badge.hp')!];
    expect([atk.getAttribute('data-milestone'), hp.getAttribute('data-milestone')]).toEqual([String(tierOf('attack', 152)), String(tierOf('health', 620))]);
    expect([atk, hp].some((b) => b.hasAttribute('data-ms-fly'))).toBe(false);
    expect(document.querySelectorAll('.mscoin, .mscoin-seat')).toHaveLength(0);
    expect([h.plays.length, h.sounds.length]).toEqual([0, 0]);
    await act(async () => r.unmount());
    // The Shop row is the one place that says so; the warband and the hand keep the flight.
    const recruit = readFileSync('packages/ui/src/Recruit.tsx', 'utf8');
    expect(recruit.match(/<Card\s+offer\b/g)).toHaveLength(1);
    expect(recruit).toMatch(/<Card\s+offer\s+uid=\{o\.uid\}\s+slideDir=\{shopSlide\(i\)\}/);
  }, 30000);
});

describe('what it must not cost', () => {
  it('moves by transform and opacity alone, with no picture mask on the flash, glint, parts or shadow', () => {
    const css = readFileSync('packages/ui/src/styles.css', 'utf8');
    for (const cls of ['mscoin-hot', 'mscoin-shine', 'mscoin-part', 'mscoin-shade', 'mscoin-glint']) {
      for (const m of css.matchAll(new RegExp(`\\.${cls}\\b[^{]*\\{([^}]*)\\}`, 'g'))) expect(m[1], cls).not.toMatch(/mask/);
    }
    expect(css).toMatch(/\.mscoin-shade \{[^}]*will-change: transform, opacity/);
    expect(readFileSync('packages/ui/src/bootWarm.ts', 'utf8')).toMatch(/warmMedallion\(\)/);
  });
});
