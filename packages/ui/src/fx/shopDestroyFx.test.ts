/**
 * @vitest-environment jsdom
 *
 * THE SHOP DESTROY GHOST (owner 2026-12-04, R-SHOP-DESTROY-FX-01). The sim half (which actions stamp a `death` cue)
 * is `packages/sim/src/shopDestroyCue.test.ts`; this pins the UI half: a `death` cue makes exactly one ghost for that
 * uid, the right variant, and nothing else makes one.
 */
import { afterEach, describe, expect, it } from 'vitest';
import {
  planShopDestroys, playShopDestroyGhost, clearShopDestroyGhosts, liveShopDestroyGhosts, resetShopDestroyFxForTest,
  shopDestroyKeyframes, SHOP_DESTROY_FX, type ShopDestroyBox,
} from './shopDestroyFx';

afterEach(() => resetShopDestroyFxForTest());

describe('planShopDestroys', () => {
  it('a plain death pops with smoke; an Echo body pops under its skull (no smoke); a Rising body fades', () => {
    const plan = planShopDestroys([
      { kind: 'death', uid: 'plain' },
      { kind: 'death', uid: 'echoer' }, { kind: 'echo', uid: 'echoer' },
      { kind: 'death', uid: 'riser', rise: true }, { kind: 'rise', uid: 'riser2' },
    ]);
    expect(plan).toEqual([
      { uid: 'plain', variant: 'pop', smoke: true },
      { uid: 'echoer', variant: 'pop', smoke: false },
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
