// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetTurnClockForTests, turnClock } from '../turnClock';

const plays: { input: { held: boolean; ended: boolean }; stop: ReturnType<typeof vi.fn> }[] = [];
let ready = true, prepared = 0;
vi.mock('./riftStage', () => ({
  warmRift: vi.fn(), prepareRift: () => { prepared++; return Promise.resolve(); }, dropRift: vi.fn(), onRiftState: () => () => {}, riftReady: () => ready,
  playRift: (_h: unknown, input: { held: boolean; ended: boolean }) => { const p = { input, stop: vi.fn() }; plays.push(p); return p; },
}));
const { RiftCountdown, useRiftMode } = await import('./RiftCountdown');
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const base = { on: true, inCombat: false, shopHeld: false, covered: false, waiting: false, ending: false, turnLength: 45 };
let root: Root, box: HTMLElement;
const show = (p: Partial<typeof base> = {}): void => act(() => root.render(<RiftCountdown {...base} {...p} />));
const hosts = (): number => document.querySelectorAll('.rift-host').length;
beforeEach(() => { vi.useFakeTimers(); plays.length = 0; ready = true; resetTurnClockForTests(); box = document.body.appendChild(document.createElement('div')); root = createRoot(box); turnClock.set(30); });
afterEach(() => { act(() => root.unmount()); box.remove(); vi.useRealTimers(); });

describe('when the rift is on the page (R-RIFT-01)', () => {
  it('waits for 0:21, and is held whenever the clock is', () => {
    show(); expect(hosts()).toBe(0);
    act(() => { turnClock.set(21); turnClock.startSecond(1000, 0); });
    expect(hosts()).toBe(2); expect(plays.at(-1)!.input.held).toBe(false);
    act(() => turnClock.hold(300)); expect(plays.at(-1)!.input.held).toBe(true);
    expect(plays).toHaveLength(1);
  });
  it('is prepared early in every Shop turn, long before it shows', () => {
    prepared = 0; show(); act(() => { vi.advanceTimersByTime(1300); }); expect(prepared).toBe(1); expect(hosts()).toBe(0);
    show({ inCombat: true }); act(() => { vi.advanceTimersByTime(5000); }); expect(prepared).toBe(1);
    show(); act(() => { vi.advanceTimersByTime(1300); }); expect(prepared).toBe(2);
  });
  it('stays open at 0:00 until the turn ends', () => {
    act(() => turnClock.set(0)); show();
    act(() => { vi.advanceTimersByTime(60000); });
    expect(hosts()).toBe(2); expect(plays.at(-1)!.input).toMatchObject({ held: false, ended: false });
  });
  it('tears open when the turn ends early, even with no countdown yet, and is gone under the gate', () => {
    show(); show({ inCombat: true, shopHeld: true });
    expect(plays.at(-1)!.input.ended).toBe(true); expect(hosts()).toBe(2);
    show({ inCombat: true, shopHeld: false }); expect(hosts()).toBe(0); expect(plays.at(-1)!.stop).toHaveBeenCalled();
  });
  it('is open while End of Turn effects play, in one go with the fight', () => {
    show(); show({ ending: true }); show({ inCombat: true, shopHeld: true });
    expect(plays).toHaveLength(1); expect(plays[0]!.input.ended).toBe(true);
  });
  it('never opens for a run loaded straight into a fight, nor behind a menu', () => {
    show({ inCombat: true, shopHeld: true }); expect(hosts()).toBe(0);
    act(() => turnClock.set(10)); show({ covered: true }); expect(hosts()).toBe(0);
  });
  it('fades out while a Versus player waits on the others', () => {
    act(() => turnClock.set(10)); show(); show({ waiting: true });
    expect(document.querySelectorAll('.rift-host.leaving')).toHaveLength(2);
    act(() => { vi.advanceTimersByTime(250); }); expect(hosts()).toBe(0);
  });
});

it('never swaps between the rift and the crystal fuse during one countdown', () => {
  let got = false;
  const Probe = ({ busy }: { busy: boolean }): null => { got = useRiftMode(busy); return null; };
  ready = false;
  act(() => root.render(<Probe busy />)); expect(got).toBe(false);
  ready = true; act(() => root.render(<Probe busy key="same" />));
  act(() => root.render(<Probe busy={false} key="same" />)); expect(got).toBe(true);
});
