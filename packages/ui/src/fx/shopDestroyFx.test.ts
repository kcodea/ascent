/**
 * @vitest-environment jsdom
 *
 * THE SHOP DESTROY GHOST (owner 2026-12-04, R-SHOP-DESTROY-FX-01). The sim half (which actions stamp a `death` cue)
 * is `packages/sim/src/shopDestroyCue.test.ts`; this pins the UI half: a `death` cue makes exactly one ghost for that
 * uid, the right variant, and nothing else makes one.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  planShopDestroys, playShopDestroyGhost, clearShopDestroyGhosts, liveShopDestroyGhosts, resetShopDestroyFxForTest,
  shopDestroyKeyframes, SHOP_DESTROY_FX, shopDestroyBeatMs, startShopDestroyBeat, shopDestroyBeatRemainingMs, type ShopDestroyBox,
} from './shopDestroyFx';
import { DESTROY_BEAT } from '../choreographer/destroyBeat';

afterEach(() => resetShopDestroyFxForTest());

describe('planShopDestroys', () => {
  it('a plain death pops with smoke; an Echo body stands for its skull to draw it in (no smoke); a Rising body fades', () => {
    const plan = planShopDestroys([
      { kind: 'death', uid: 'plain' },
      { kind: 'death', uid: 'echoer' }, { kind: 'echo', uid: 'echoer' },
      { kind: 'death', uid: 'riser', rise: true }, { kind: 'rise', uid: 'riser2' },
    ]);
    expect(plan).toEqual([
      { uid: 'plain', variant: 'pop', smoke: true },
      { uid: 'echoer', variant: 'pull', smoke: false },
      { uid: 'riser', variant: 'fade', smoke: false },
    ]);
  });

  it('only a death makes a ghost (an Echo on a body that stays, a risen arrival: none), once per uid', () => {
    expect(planShopDestroys([{ kind: 'echo', uid: 'a' }, { kind: 'rise', uid: 'b' }])).toEqual([]);
    expect(planShopDestroys([{ kind: 'death', uid: 'a' }, { kind: 'death', uid: 'a' }])).toHaveLength(1);
    expect(planShopDestroys([])).toEqual([]);
  });
});

describe('shopDestroyKeyframes', () => {
  it('anticipation then combat\'s pop, inside the brief\'s window; reduced motion is a plain fade', () => {
    const pop = shopDestroyKeyframes('pop');
    expect(pop.ms).toBe(SHOP_DESTROY_FX.struckMs + SHOP_DESTROY_FX.popMs);
    expect(pop.ms).toBeGreaterThanOrEqual(400);
    expect(pop.ms).toBeLessThanOrEqual(650);
    expect(pop.frames.at(-1)!.opacity).toBe(0);
    const rapid = shopDestroyKeyframes('pop', { rapid: true });
    expect(rapid.ms, 'rapid input skips the anticipation').toBe(SHOP_DESTROY_FX.popMs);
    const reduced = shopDestroyKeyframes('pop', { reduced: true });
    expect(reduced.frames).toEqual([{ opacity: 1 }, { opacity: 0 }]);
    for (const f of [...pop.frames, ...shopDestroyKeyframes('fade').frames]) {
      // Only compositor properties plus combat's one-shot filter flash. Nothing that relayouts.
      for (const k of Object.keys(f)) expect(['offset', 'easing', 'transform', 'opacity', 'filter']).toContain(k);
    }
  });
});

describe('playShopDestroyGhost', () => {
  const boxFor = (uid: string): ShopDestroyBox => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const el = document.createElement('div');
    el.className = 'card sel';
    el.dataset.uid = uid;
    el.innerHTML = `<span data-uid="${uid}-inner">art</span>`;
    // The live card has already been removed by React: only the detached node is left.
    return { el, host, left: 10, top: 20, width: 100, height: 140 };
  };

  it('stands one ghost at the body\'s old slot, stripped of its identity, and drops it on clear', () => {
    const box = boxFor('dead');
    expect(playShopDestroyGhost('dead', box, 'pop')).toBeGreaterThan(0);
    const ghost = box.host.querySelector<HTMLElement>('.shopdestroy-ghost')!;
    expect(ghost).not.toBeNull();
    expect(ghost.style.left).toBe('10px');
    expect(ghost.style.top).toBe('20px');
    expect(ghost.hasAttribute('data-uid'), 'a ghost must never be found as the live card').toBe(false);
    expect(ghost.querySelector('[data-uid]')).toBeNull();
    expect(ghost.classList.contains('sel')).toBe(false);
    expect(liveShopDestroyGhosts()).toBe(1);
    clearShopDestroyGhosts();
    expect(liveShopDestroyGhosts()).toBe(0);
    expect(box.host.querySelector('.shopdestroy-ghost')).toBeNull();
  });

  it('a body is destroyed once: a second cue for the same uid plays nothing', () => {
    const box = boxFor('once');
    expect(playShopDestroyGhost('once', box, 'pop')).toBeGreaterThan(0);
    expect(playShopDestroyGhost('once', box, 'pop')).toBe(0);
    expect(liveShopDestroyGhosts()).toBe(1);
  });

  it('no ghost when the host is gone or the box was never laid out', () => {
    const box = boxFor('x');
    box.host.remove();
    expect(playShopDestroyGhost('x', box, 'pop')).toBe(0);
    const flat = { ...boxFor('y'), width: 0 };
    expect(playShopDestroyGhost('y', flat, 'pop')).toBe(0);
    expect(liveShopDestroyGhosts()).toBe(0);
  });
});

describe('the destroy beat (Shop half)', () => {
  it('reserves one beat per destroy, staggered; nothing under rapid input; the plain fade under reduced motion', () => {
    expect(shopDestroyBeatMs(0)).toBe(0);
    expect(shopDestroyBeatMs(1)).toBe(DESTROY_BEAT.beatMs);
    expect(shopDestroyBeatMs(2)).toBe(DESTROY_BEAT.beatMs + DESTROY_BEAT.staggerMs);
    expect(shopDestroyBeatMs(3, { rapid: true })).toBe(0);
    expect(shopDestroyBeatMs(1, { reduced: true })).toBe(SHOP_DESTROY_FX.reducedMs);
    // It reads within the brief's 300 to 400 ms, and ends before the ghost's pop does (the card has died, not vanished).
    expect(DESTROY_BEAT.beatMs).toBeGreaterThanOrEqual(300);
    expect(DESTROY_BEAT.beatMs).toBeLessThanOrEqual(400);
    expect(DESTROY_BEAT.beatMs).toBeLessThan(SHOP_DESTROY_FX.struckMs + SHOP_DESTROY_FX.popMs);
  });

  it('publishes the window to the other watchers of the action, and a clear ends it (a skip reaches the same screen)', () => {
    startShopDestroyBeat(360);
    const left = shopDestroyBeatRemainingMs();
    expect(left).toBeGreaterThan(300);
    expect(left).toBeLessThanOrEqual(360);
    clearShopDestroyGhosts();
    expect(shopDestroyBeatRemainingMs()).toBe(0);
  });

  it('a staggered ghost starts late and rings its sound as it starts, once', () => {
    vi.useFakeTimers();
    try {
      const host = document.createElement('div');
      document.body.appendChild(host);
      const el = document.createElement('div');
      el.className = 'card';
      const rang: string[] = [];
      const total = playShopDestroyGhost('late', { el, host, left: 0, top: 0, width: 100, height: 140 }, 'pop', { delayMs: 110, onStart: () => rang.push('late') });
      expect(total).toBe(110 + SHOP_DESTROY_FX.struckMs + SHOP_DESTROY_FX.popMs);
      expect(rang, 'not before its turn').toEqual([]);
      vi.advanceTimersByTime(110);
      expect(rang).toEqual(['late']);
      vi.advanceTimersByTime(2000);
      expect(rang).toEqual(['late']);
      expect(liveShopDestroyGhosts(), 'removed when it ends').toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });
});
