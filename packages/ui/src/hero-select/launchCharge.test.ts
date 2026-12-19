// @vitest-environment jsdom
/** R-LOCATION-LAUNCH-01 (owner 2026-12-16): the lights round the hero stay on the portrait when the screen's scale changes. */
import { beforeEach, expect, it, vi } from 'vitest';

let vw = 2000;
const listeners = new Set<() => void>();
vi.mock('../stage', () => ({ stageViewport: () => ({ w: vw, h: vw / 2 }), onStageChange: (fn: () => void) => { listeners.add(fn); return () => listeners.delete(fn); } }));
import { LaunchCharge } from './launchCharge';

const scene = { stage: { w: 2000, h: 1000 }, clip: { x: 1000, y: 400, r: 200 } } as unknown as ConstructorParameters<typeof LaunchCharge>[1];
beforeEach(() => { vw = 2000; listeners.clear(); document.body.innerHTML = ''; });

it('keeps its share of the screen as the stage refits, and lets go when it is done', () => {
  const c = new LaunchCharge(document.body, scene, {} as ConstructorParameters<typeof LaunchCharge>[2]);
  expect(c.root.style.width).toBe('2000px');
  vw = 1600; // the run's zoom: the same screen is now 1600 layout px across
  listeners.forEach((fn) => fn());
  expect(c.root.style.transform).toBe('scale(0.8)');
  expect(c.root.style.transformOrigin).toBe('0 0');
  c.destroy();
  expect(listeners.size).toBe(0);
  expect(document.body.contains(c.root)).toBe(false);
});
