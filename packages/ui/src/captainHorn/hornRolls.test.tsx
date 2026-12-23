// @vitest-environment jsdom
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { combatSide, makeRng, simulate, type BoardMinion, type CombatResult } from '@game/core';
import { CARD_INDEX } from '@game/content';
import { mount, type Mounted } from '../renderedText.mount';
import { useCombatReplay, type CombatReplay } from '../useCombatReplay';
import { heldFor, releaseAllStats } from '../fx/statHold';
import { CAPTAIN_ID, HORN } from './hornTiming';

/**
 * R-CAPTAIN-HORN-01: two Shouts close together in a real fight. The second one's beat starts while the first one's number is still
 * counting up; that old counter must stop, or it spends the second gain before the second light has landed.
 */
let ui: Mounted | null = null, replay: CombatReplay | null = null;
const els = new Map<string, HTMLElement>();
/** Only the Captain and the Dwarf stand on screen: a swing whose bodies are not found is timed by the replay's own clock. */
const onScreen = new Set<string>();
const findEl = (uid: string): Element | null => {
  if (!onScreen.has(uid)) return null;
  let el = els.get(uid);
  if (!el) {
    el = document.createElement('div');
    el.innerHTML = '<div class="card"></div>';
    const at = els.size * 200;
    el.getBoundingClientRect = () => ({ left: at, top: 100, width: 190, height: 230, right: at + 190, bottom: 330, x: at, y: 100, toJSON: () => null });
    els.set(uid, el);
  }
  return el;
};
function Harness({ combat }: { combat: CombatResult }) {
  replay = useCombatReplay(combat, { active: true, findEl, combatSpeed: 1, paused: false });
  return null;
}

describe('two horns close together in a fight', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date', 'performance', 'requestAnimationFrame', 'cancelAnimationFrame'] });
  });
  afterEach(() => { ui?.unmount(); ui = null; replay = null; els.clear(); onScreen.clear(); releaseAllStats(); vi.useRealTimers(); });

  it('each gain is withheld whole while its own light is still on the way', () => {
    const bm = (cardId: string, attack: number, health: number): BoardMinion => ({ cardId, attack, health, keywords: [], golden: false }) as unknown as BoardMinion;
    const combat = simulate(
      [bm('b2_dawnclaw', 1, 1), bm(CAPTAIN_ID, 1, 9999), bm('dw_brunni', 1, 9999), bm('drummer', 1, 9999)], [bm('sandbag', 50, 9999)],
      makeRng(4), CARD_INDEX, combatSide({ tier: 4 }), combatSide({ tier: 4 }),
    );
    const dwarf = combat.initial.player.find((u) => u.cardId === 'dw_brunni')!.uid;
    for (const u of combat.initial.player) if (u.cardId === CAPTAIN_ID || u.uid === dwarf) onScreen.add(u.uid);
    expect(combat.events.filter((e) => e.type === 'buff' && e.target === dwarf && e.attack === 3).length).toBeGreaterThanOrEqual(2);
    ui = mount(<Harness combat={combat} />);
    /** What was withheld each ms step, and when each gain was committed (its beat began). */
    const began: number[] = [], log: { t: number; attack: number }[] = [];
    let beat = replay!.beatIdx;
    for (let t = 0; t < 8000 && !replay!.done; t += 10) {
      act(() => { vi.advanceTimersByTime(10); });
      const attack = heldFor(dwarf)?.attack ?? 0;
      if (replay!.beatIdx !== beat) { beat = replay!.beatIdx; if (attack === 3) began.push(t); }
      log.push({ t, attack });
    }
    expect(began.length).toBeGreaterThanOrEqual(2);
    // (The fight's own speed has ramped up a little by now, so the light lands sooner than at 1x: only the way there is checked.)
    for (const from of began) {
      const early = log.filter((x) => x.t >= from && x.t < from + HORN.blow).map((x) => x.attack);
      expect(Math.min(...early)).toBe(3);
    }
  });
});
