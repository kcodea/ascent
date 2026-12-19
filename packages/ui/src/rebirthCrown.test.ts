import { describe, expect, it } from 'vitest';
import cfg from './minionFrame/minionFrames.json';
import measured from './minionFrame/minionFrame.measured.json';
import { HEATER_WALK, HEATER_WINDOW } from './rebirthCrown';

// The Rebirth flame crown on a Taunt card follows the BUILT shield, not the old one (owner 2026-12-02: "All instances
// of the old taunt frame should be replaced at this point"). Its rim walk is the measured `--heater` clip's points and
// its window is the measured window at the Taunt `--sh`.
const t = (measured as unknown as { taunt: { heater: string; winW: number; winH: number } }).taunt;
const sh = (cfg as unknown as { sh: { taunt: number } }).sh.taunt;
const heater = t.heater.replace(/^polygon\(|\)$/g, '').split(',').map((p) => p.trim().split(/\s+/).map((v) => Number(v.replace('%', ''))) as [number, number]);

describe('Rebirth crown on the Taunt shield', () => {
  it('walks points of the built shield\'s traced window', () => {
    for (const [x, y] of HEATER_WALK) expect(heater.some(([hx, hy]) => hx === x && hy === y), `${x}% ${y}%`).toBe(true);
    // over the top: from the left flank, through the crest, to the right flank
    expect(HEATER_WALK[0]![0]).toBeLessThan(10);
    expect(HEATER_WALK[HEATER_WALK.length - 1]![0]).toBeGreaterThan(90);
    expect(HEATER_WALK.some(([, y]) => y < 1)).toBe(true);
  });
  it('is sized to the built shield\'s window', () => {
    expect(HEATER_WINDOW.w).toBeCloseTo(t.winW * sh * 100, 1);
    expect(HEATER_WINDOW.h).toBeCloseTo(t.winH * sh * 100, 1);
  });
});
