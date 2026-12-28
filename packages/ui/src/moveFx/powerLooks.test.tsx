// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LookCall } from './moveFx';

const played: Array<{ id: string; call: LookCall }> = [], fell: string[] = [];
let drawn = true;
vi.mock('./moveFx', async (orig) => ({ ...(await orig<object>()), playLook: (id: string, call: LookCall) => { if (!drawn) return null; played.push({ id, call }); return () => {}; } }));
vi.mock('../fx/playDef', () => ({ canPlayDefs: () => true, playDef: (id: string) => { fell.push(id); return null; } }));

import { mount, type Mounted } from '../renderedText.mount';
import { type Look } from './look';
import { lightAt, poseAt } from './moveFx';
import { EQUIP_CLICK_MS, POWER_LOOKS } from './powerLooks';
import { rimAt } from './powerMoves';
import { playPowerSent, untilClick, useEquipmentBackFx } from './powerPlays';

const all = Object.entries(POWER_LOOKS) as Array<[string, Look]>;
const css = readFileSync(join(__dirname, '../styles.css'), 'utf8');
const src = (f: string): string => readFileSync(join(__dirname, '..', f), 'utf8');

beforeEach(() => { played.length = 0; fell.length = 0; drawn = true; document.body.innerHTML = ''; });

describe('R-FX-POWER-LOOKS-01: the hero power and the Equipment slot', () => {
  it('each is gone in about a second, in front, and leaves what it plays on as it was', () => {
    for (const [id, l] of all) {
      expect(l.ms, id).toBeLessThanOrEqual(1100);
      expect(l.front, id).toBe(true);
      for (const on of ['S', 'T'] as const) {
        const p = poseAt(l.steps, on, l.ms, 0);
        expect([p.s, p.x, p.y, p.r, p.a], `${id} ${on}`).toEqual([1, 0, 0, 0, 1]);
        expect(lightAt(l.steps, on, l.ms, 0).a, id).toBe(0);
      }
    }
  });
  it('the heat runs first and the click comes where it meets', () => {
    const { steps } = POWER_LOOKS['equipment-spark'];
    expect(steps.filter((s) => s.at === 0).map((s) => s.move)).toEqual(['meet']);
    expect(steps.filter((s) => s.at > 0).every((s) => s.at === EQUIP_CLICK_MS)).toBe(true);
  });
  it('light runs round a square slot in its own shape, and round a card in its oval', () => {
    const spot = { x: 0, y: 0, k: 1, rx: 60, ry: 60 }, corner = Math.hypot(...rimAt(spot, Math.PI / 4, 1));
    expect(corner).toBeGreaterThan(70);
    expect(Math.hypot(...rimAt(spot, 0, 1))).toBeCloseTo(60);
    expect(rimAt({ ...spot, ry: 80 }, Math.PI / 2, 1)[1]).toBeCloseTo(80);
  });
  it('used up never hides or moves the slot: its picture only greys, and stays', () => {
    const { steps, ms } = POWER_LOOKS['equipment-used-up'] as Look;
    for (let t = 0; t <= ms; t += 50) expect([poseAt(steps, 'T', t, 0).a, poseAt(steps, 'T', t, 0).s]).toEqual([1, 1]);
    expect(css).toMatch(/\.equipslot\.spent \.heropowerbtn \.hpb-art \{ transition: opacity 420ms ease 260ms/);
  });
  it('what follows a press waits for its click', () => {
    expect(untilClick(1000, 1000)).toBe(EQUIP_CLICK_MS);
    expect(untilClick(1000, 1100)).toBe(EQUIP_CLICK_MS - 100);
    expect(untilClick(1000, 5000)).toBe(0);
    expect(untilClick(-Infinity, 0)).toBe(0);
  });
  it('a pick is sent from the armed button into the card, in the slot\'s fire from an Equipment', () => {
    document.body.innerHTML = '<button id="b"></button><div data-zone="warband"><div class="card" data-uid="m1"></div></div>';
    const b = document.getElementById('b')!;
    playPowerSent(b, 'm1', { x: 5, y: 6 }, false);
    playPowerSent(b, 'm1', { x: 5, y: 6 }, true);
    expect(played.map((p) => p.id)).toEqual(['hero-power-target', 'hero-power-target']);
    expect(played[0]!.call.from).toBeDefined();
    expect((played[0]!.call.to[0]!.card as HTMLElement).dataset.uid).toBe('m1');
    expect(played.map((p) => p.call.colour)).toEqual([undefined, 'fire']);
    drawn = false;
    playPowerSent(b, 'm1', { x: 5, y: 6 }, false);
    expect(fell).toEqual(['hero-power-target']);
  });
  it('an Equipment with an effect of its own does not also send the plain ribbon, and both powers and the slot play on the press', () => {
    expect(src('Recruit.tsx')).toContain('if (!equipArmed || !equipDef?.useFxId) playPowerSent(anchorEl, target.uid, p, equipArmed);');
    expect(src('StatusBar.tsx').match(/playDef\('hero-power-spark', \{ source: c, target: c \}\)/g)).toHaveLength(1); // the second power
    expect(src('StatusBar.tsx')).toContain("playDef('equipment-spark', { source: c, target: c, cursor: c })");
  });
});

describe('the Equipment comes back', () => {
  let ui: Mounted;
  const Probe = (p: { uses: number; seen?: boolean; held?: boolean; run?: string }): null => { useEquipmentBackFx(p.uses, p.held ?? true, p.seen ?? true, p.run ?? 'a'); return null; };
  const slot = (): void => { const d = document.createElement('div'); d.className = 'statusbar'; d.innerHTML = '<div class="equipslot"><button class="heropowerbtn"></button></div>'; document.body.append(d); };
  beforeEach(() => { ui = mount(<Probe uses={1} run="none" />); slot(); });
  afterEach(() => { ui.unmount(); });
  it('lights once when a charge returns, and not before the player can see the Shop', () => {
    ui.render(<Probe uses={1} />); ui.render(<Probe uses={0} />);
    expect(played).toHaveLength(0);
    ui.render(<Probe uses={1} seen={false} />);
    expect(played).toHaveLength(0);
    ui.render(<Probe uses={1} />); ui.render(<Probe uses={2} />);
    expect(played.map((p) => p.id)).toEqual(['equipment-back']);
  });
  it('stays quiet for a new Equipment, for one that was lost, and for another run', () => {
    ui.render(<Probe uses={0} held={false} />); ui.render(<Probe uses={1} />);
    ui.render(<Probe uses={0} />); ui.render(<Probe uses={0} held={false} />); ui.render(<Probe uses={1} />);
    ui.render(<Probe uses={0} />); ui.render(<Probe uses={1} run="b" />);
    expect(played).toHaveLength(0);
  });
});
