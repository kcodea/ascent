/**
 * R-FX-SUNMANE-WAVE-01, the order (owner 2026-12-18: *"Have the attack start then the rally animation go off, not the
 * animation before the attack"*): the spreading Rally's wave launches INSIDE the wind-up, after the attack starts, and
 * the swing holds only as long as its first Beast needs to light. Every other Rally keeps its pause at the top.
 */
import { describe, expect, it } from 'vitest';
import { playLunge } from './lunge';
import { getLungeConfig } from '../../lungeConfig';

const fakeEl = (): Element => ({
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 80, height: 100 }),
  classList: { contains: () => false },
  querySelector: () => null,
}) as unknown as Element;
const base = () => ({
  attacker: fakeEl(), dx: 0, dy: -300, speed: 1,
  strike: { x: 0, y: -206 }, strikeDur: 0.16, leadTilt: 7, attackerRebound: 5,
  onContact: () => {},
});

/** Walk the timeline in 2 ms steps, so each callback sees the time it was placed at. */
const scan = (tl: ReturnType<typeof playLunge>): void => {
  tl.pause();
  for (let t = 0; t <= tl.duration() + 0.002; t += 0.002) tl.time(t);
};

describe('the Solar Wave in the swing', () => {
  it('launches after the attack starts, inside the wind-up, and adds no pause when its first Beast lights in time', () => {
    const c = getLungeConfig();
    let at = -1;
    const plain = playLunge({ ...base() });
    const tl = playLunge({ ...base(), spreadAtMs: 40, spreadGateMs: 100, onSpreadLaunch: () => { at = tl.time(); } });
    scan(tl);
    expect(at).toBeGreaterThan(0); // the attack had started
    expect(at).toBeLessThan(c.windupDur); // before the top of the wind-up
    expect(tl.duration()).toBeCloseTo(plain.duration(), 5); // no stock Rally pause
  });

  it('holds at the top only until the strike can connect after the gate', () => {
    const c = getLungeConfig();
    let contact = -1;
    const tl = playLunge({
      ...base(), spreadAtMs: 40, spreadGateMs: 2000, onSpreadLaunch: () => {},
      onContact: () => { contact = tl.time(); },
    });
    scan(tl);
    expect(Math.abs(contact - (0.04 + 2))).toBeLessThan(0.005); // contact lands exactly at launch + gate
    expect(contact).toBeGreaterThan(c.windupDur + 0.16);
  });

  it('a stock Rally still pulses and pauses at the top of the wind-up, before the strike', () => {
    const c = getLungeConfig();
    let pulse = -1;
    const tl = playLunge({ ...base(), rallyPauseMs: 440, onRallyPulse: () => { pulse = tl.time(); } });
    scan(tl);
    expect(Math.abs(pulse - c.windupDur)).toBeLessThan(0.005);
  });
});
