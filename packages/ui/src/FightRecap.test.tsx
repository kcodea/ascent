// @vitest-environment jsdom
/**
 * THE FIGHT SUMMARY (R-SUMMARY-PANEL-01, Casey 2027-01-02), rendered. Pins: the result, one damage line and the win / draw / lose
 * chances are the same with and without gains; every gain shows its amount and name; Log swaps in Procs + Log and comes back;
 * Replay only when offered; Close plays the way back first and closes once; the sounds; nothing in its stylesheet loops; no `title=`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import type { CombatResult, MinionSnapshot } from '@game/core';
import { createLobbyRun, playerOpponent } from '@game/sim';
import { mount, type Mounted } from './renderedText.mount';
import { FightRecap, type FightRecapProps } from './FightRecap';

const played = vi.hoisted(() => [] as string[]);
vi.mock('./sfx', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./sfx')>()),
  playFxSound: (clip: string) => { played.push(clip); return null; },
}));

let ui: Mounted | null = null;
afterEach(() => { ui?.unmount(); ui = null; });

const snap = (uid: string, name: string): MinionSnapshot =>
  ({ uid, cardId: `card_${uid}`, name, tribe: 'neutral', attack: 1, health: 1, keywords: [] } as MinionSnapshot);

const empty: CombatResult = {
  events: [], result: 'lose', playerDamage: 4, playerDeathrattles: 0, enemyDeaths: 0,
  initial: { player: [snap('p1', 'Brute')], enemy: [snap('e1', 'Foe')] },
};

const props = (over: Partial<FightRecapProps> = {}): FightRecapProps => ({
  result: 'lose', combatOdds: null, lastCombat: empty, lobby: undefined, wave: 3, mode: 'lobby' as FightRecapProps['mode'],
  procs: [{ text: '0 attacks', kind: 'total' }], fullLog: [], onClose: () => {}, ...over,
});

const text = (): string => document.querySelector('.fr-ov')?.textContent ?? '';
const click = (el: Element | null): void => { act(() => { (el as HTMLElement).click(); }); };

const $ = <T extends Element = HTMLElement>(sel: string): T | null => document.querySelector<T>(sel);
const button = (label: string): HTMLButtonElement | undefined => [...document.querySelectorAll<HTMLButtonElement>('.fr-btn')].find((b) => b.textContent === label);
const odds = { win: 0.61, draw: 0.08, lose: 0.31, avgLossDamage: 4, avgWinDamage: 6.2 };
beforeEach(() => { played.length = 0; vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

describe('the fight Summary', () => {
  it('reads the same with and without gains: result, one damage line, the three chances', () => {
    const win: CombatResult = { ...empty, result: 'win', enemyDamage: 5 };
    const main = (): string => `${$('.fr-head')!.textContent} | ${$('.fr-odds')!.textContent}`;
    ui = mount(<FightRecap {...props({ result: 'win', lastCombat: win, combatOdds: odds })} />);
    const bare = main();
    expect(bare).toBe('Victory5 damage dealt | 61% to win31% to lose8% draw');
    expect(document.querySelectorAll('.fr-gain')).toHaveLength(0);
    expect($('.fr-ov [title]')).toBeNull();
    ui.render(<FightRecap {...props({ result: 'win', lastCombat: { ...win, playerFreeRolls: 2, playerTavernBuyGain: { attack: 2, health: 2 } }, combatOdds: odds })} />);
    expect(main()).toBe(bare);
    expect([...document.querySelectorAll('.fr-gain')].map((g) => g.getAttribute('aria-label'))).toEqual(['Your Shop: +2/+2', 'Free rerolls: +2']);
    expect(document.querySelectorAll('.fr-gain.next')).toHaveLength(1); // the rerolls: next Shop only
  });

  it('a loss says what it cost, and a draw says No damage', () => {
    ui = mount(<FightRecap {...props()} />);
    expect($('.fr-head')!.textContent).toBe('Defeat4 damage taken');
    ui.render(<FightRecap {...props({ result: 'draw', lastCombat: { ...empty, result: 'draw', playerDamage: 0 } })} />);
    expect($('.fr-head')!.textContent).toBe('DrawNo damage');
  });

  it('the bar splits by the chances, and a side with no chance is not drawn', () => {
    ui = mount(<FightRecap {...props({ combatOdds: odds })} />);
    expect($('.fr-side.win')!.style.width).toBe('61%');
    expect($('.fr-side.draw')!.style.left).toBe('61%');
    expect($('.fr-side.lose')!.style.width).toBe('31%');
    ui.render(<FightRecap {...props({ combatOdds: { win: 1, draw: 0, lose: 0, avgLossDamage: 0 } })} />);
    expect($('.fr-side.lose')).toBeNull();
    expect($('.fr-draw')).toBeNull();
    expect($('.fr-odds')!.textContent).toBe('100% to win0% to lose');
  });

  it('Log swaps in Procs and Log in the same panel, and Summary comes back without replaying the entrance', () => {
    ui = mount(<FightRecap {...props({ combatOdds: odds })} />);
    expect($('.fr-lines')).toBeNull();
    click(button('Log')!);
    expect($('.fr-odds')).toBeNull();
    expect(text()).toContain('0 attacks');
    click([...document.querySelectorAll('[role="tab"]')].find((t) => t.textContent === 'Log') ?? null);
    expect(text()).toContain('No blows were struck.');
    click(button('Summary')!);
    expect($('.fr-odds')).not.toBeNull();
    expect($('.fr-panel')!.classList.contains('seen')).toBe(true);
  });

  it('offers Replay only when a replay is available', () => {
    ui = mount(<FightRecap {...props()} />);
    expect(button('Replay')).toBeUndefined();
    const onWatch = vi.fn();
    ui.render(<FightRecap {...props({ onWatchReplay: onWatch })} />);
    click(button('Replay')!);
    expect(onWatch).toHaveBeenCalledOnce();
  });

  it('Close plays the way back to the board, then closes once', () => {
    const onClose = vi.fn();
    ui = mount(<FightRecap {...props({ onClose })} />);
    click(button('Close')!);
    click($('.fr-ov')); // a second press while it is leaving does nothing
    expect($('.fr-ov')!.classList.contains('closing')).toBe(true);
    expect(onClose).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(700); });
    expect(onClose).toHaveBeenCalledOnce();
    expect(played).toEqual(['inspect', 'clickthock', 'inspect']); // the opening, then the way back once
  });

  it('plays interface sounds: the opening once, a soft swoosh per gain, and a ting only for a win', () => {
    const win: CombatResult = { ...empty, result: 'win', playerFreeRolls: 2, playerMaxGoldGain: 1 };
    ui = mount(<FightRecap {...props({ result: 'win', lastCombat: win })} />);
    ui.render(<FightRecap {...props({ result: 'win', lastCombat: win, combatOdds: odds })} />); // the odds arrive late
    expect(played).toEqual(['inspect', 'clickthock', 'fx/quest-arrive', 'fx/tiny-swoosh', 'fx/tiny-swoosh']);
    ui.unmount(); played.length = 0;
    ui = mount(<FightRecap {...props()} />);
    expect(played).toEqual(['inspect', 'clickthock']);
  });

  it('nothing in its stylesheet loops, and reduced motion drops every animation', () => {
    const css = fs.readFileSync(path.join(__dirname, 'fightRecap/fightRecap.css'), 'utf8');
    expect(css).not.toMatch(/infinite/);
    expect(css).toMatch(/prefers-reduced-motion: reduce\) \{ \.fr-ov,[^}]*animation: none !important/);
  });

  it('holds the board\'s endless loops still while it is up, so the blur costs nothing, and lets them go after', () => {
    const anim = (iterations: number) => { const a = { playState: 'running', effect: { getTiming: () => ({ iterations }) }, pause: vi.fn(() => { a.playState = 'paused'; }), play: vi.fn(() => { a.playState = 'running'; }) }; return a; };
    const loop = anim(Infinity), once = anim(1);
    (document as unknown as { getAnimations?: () => unknown[] }).getAnimations = () => [loop, once];
    ui = mount(<FightRecap {...props()} />);
    expect(loop.playState).toBe('paused');
    expect(once.pause).not.toHaveBeenCalled();
    ui.unmount(); ui = null;
    expect(loop.playState).toBe('running');
    delete (document as unknown as { getAnimations?: () => unknown[] }).getAnimations;
  });

  it('an invulnerable foe (the Gauntlet opponent, R-GAUNTLET-02) is never dealt damage; a lobby foe is', () => {
    const lobby = createLobbyRun(11, 'aster', {}, 'lobby').lobby!;
    const win: CombatResult = { ...empty, result: 'win', enemyDamage: 5 };
    ui = mount(<FightRecap {...props({ result: 'win', lastCombat: win, lobby })} />);
    expect($('.fr-head')!.textContent).toBe('Victory5 damage dealt');
    ui.unmount();
    playerOpponent(lobby)!.seat.invulnerable = true;
    ui = mount(<FightRecap {...props({ result: 'win', lastCombat: win, lobby: { ...lobby }, mode: 'gauntlet' })} />);
    expect($('.fr-head')!.textContent).toBe('VictoryNo damage');
  });
});
