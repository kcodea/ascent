// @vitest-environment jsdom
/** The Card Effects panel (R-FX-COALESCE-01): what it shows is what ships, what it changes is what plays, and it is never lost or shipped by accident. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FireBuf } from '../felFire/fireMesh';
import { BUILDS, buildOf } from './formConfig';
import { drawForm, FORM_MAX, planForm } from './formDraw';
import { copyFlat, flatOf, flatten, listBuilds, MOMENTS, resetFlat, setFlat, unflatten } from './formTune';

afterEach(() => { for (const [m] of MOMENTS) resetFlat(m); });

describe('the Card Effects panel', () => {
  it('covers every moment, and shows each as it ships: read out and put back, it draws the very same picture', () => {
    expect(MOMENTS.map(([m]) => m).sort()).toEqual(Object.keys(BUILDS).sort());
    for (const [m] of MOMENTS) for (const dir of [1, -1] as const) {
      const a = planForm(BUILDS[m], dir), b = planForm(unflatten(flatten(BUILDS[m]), BUILDS[m]), dir), x = new FireBuf(FORM_MAX), y = new FireBuf(FORM_MAX);
      expect([b.ms, b.artMs]).toEqual([a.ms, a.artMs]);
      for (let t = 0; t < a.ms; t += 40) {
        const spot = { x: 300, y: 300, w: 200, tilt: 0, shape: 'plate' as const, set: 0, seed: 0.4, pattern: 0 };
        x.reset(); y.reset();
        drawForm(x, a, { ...spot }, t); drawForm(y, b, { ...spot }, t);
        expect(y.n).toBe(x.n);
        expect(y.v.slice(0, y.n * 20)).toEqual(x.v.slice(0, x.n * 20));
      }
    }
  });
  it('a change plays at once, for that moment alone, and Reset brings back what ships', () => {
    setFlat('drop', 'smoke', 0); setFlat('drop', 'art', 60);
    expect(buildOf('drop').smoke).toBeUndefined();
    expect(buildOf('drop').art).toBe(60);
    expect(buildOf('hand')).toBe(BUILDS.hand);
    copyFlat('hand', 'drop');
    expect(flatOf('drop')).toEqual(flatOf('hand'));
    resetFlat('drop');
    expect(buildOf('drop')).toBe(BUILDS.drop);
  });
  it('stays after a reload', async () => {
    setFlat('drop', 'sparks', 1); setFlat('drop', 'sparks.amt', 85);
    vi.resetModules();
    await import('./formTune');
    expect((await import('./formConfig')).buildOf('drop').sparks?.amt).toBe(0.85);
  });
  it('what ships is the list he sent, word for word (2026-12-30, 11:48 PM ET), but for the drop: its detail says what he saw, and it is 20% softer and smaller, as he asked after', () => {
    expect(listBuilds().split('\n')).toEqual([
      'Card builds',
      'Drop a minion: Edges inward (edge light 152%, detail 195%, effect size 80%), light (strength 16%), glow (strength 92%, start -35 ms, width 95%), dust (amount 20%, size 40%, reach 125%, fade out 235 ms), slow motes (amount 64%, speed 105%, size 60%, reach 165%, fade out 800 ms), smoke (strength 108%, speed 185%, start -90 ms, reach 115%, wind 5%, wind direction -55°, randomness 5%, end 865 ms, fade out 315 ms), settle (strength 45%, speed 105%, start 35 ms). Overall speed 90%, art starts 0 ms, art fade 65 ms.',
      'Arrives in hand: Center outward (edge light 125%, detail 195%), light (strength 20%), glow (strength 115%, start -150 ms, width 95%), outline (strength 35%, speed 300%, start 185 ms), sparks (amount 15%, size 60%, reach 135%), slow motes (amount 155%, speed 105%, size 60%, reach 135%, fade out 800 ms), smoke (strength 95%, reach 125%, randomness 5%, end 730 ms, fade out 150 ms), settle (strength 130%, speed 195%, start 65 ms). Overall speed 100%, art starts 100 ms, art fade 195 ms.',
      'Triple Reward: Center outward (edge light 125%, detail 195%), light (strength 20%), glow (strength 115%, start -150 ms, width 95%), outline (strength 35%, speed 300%, start 185 ms), sparks (amount 155%, size 60%, reach 135%), dust (amount 120%, size 70%, reach 135%, fade out 235 ms), slow motes (amount 155%, speed 105%, size 60%, reach 135%, fade out 800 ms), smoke (strength 45%, reach 115%, end 730 ms, fade out 150 ms), settle (strength 130%, speed 195%, start 65 ms). Overall speed 100%, art starts 100 ms, art fade 195 ms.',
      'Spell, no target: Center outward (edge light 125%, detail 195%), light (strength 40%, speed 115%), glow (strength 115%, start -150 ms, width 95%), outline (strength 5%, speed 300%, start 185 ms), edge pulse (strength 10%, thickness 220%), sparks (amount 155%, size 60%, reach 135%), dust (amount 120%, size 70%, reach 135%, fade out 235 ms), slow motes (amount 155%, speed 105%, size 60%, reach 135%, fade out 800 ms), smoke (strength 10%, reach 115%, end 730 ms, fade out 150 ms), settle (strength 130%, speed 195%, start 65 ms). Overall speed 100%, art starts 0 ms, art fade 205 ms.',
      'Spell, aimed: Edges inward (edge light 200%, detail 195%), light (strength 35%, speed 110%), glow (strength 115%, start -150 ms, width 95%), edge pulse (strength 10%, thickness 220%), sparks (amount 155%, size 60%, reach 135%), dust (amount 120%, size 70%, reach 135%, fade out 235 ms), slow motes (amount 155%, speed 105%, size 60%, reach 135%, fade out 800 ms), smoke (strength 10%, reach 115%, end 730 ms, fade out 150 ms), settle (strength 130%, speed 195%, start 65 ms). Overall speed 100%, art starts 0 ms, art fade 150 ms.',
      'Unused Whispers: Edges inward (edge light 200%, detail 195%), light (strength 35%, speed 110%), glow (strength 115%, start -150 ms, width 95%), edge pulse (strength 10%, thickness 220%), sparks (amount 155%, size 60%, reach 135%), dust (amount 120%, size 70%, reach 135%, fade out 235 ms), slow motes (amount 155%, speed 105%, size 60%, reach 135%, fade out 800 ms), smoke (strength 10%, reach 115%, end 730 ms, fade out 150 ms), settle (strength 130%, speed 195%, start 65 ms). Overall speed 100%, art starts 100 ms, art fade 195 ms.',
      'Start of Turn arrival: Center outward (edge light 125%, detail 195%), light (strength 20%), glow (strength 115%, start -150 ms, width 95%), outline (strength 35%, speed 300%, start 185 ms), sparks (amount 155%, size 60%, reach 135%), dust (amount 30%, size 70%, reach 135%, fade out 235 ms), slow motes (amount 170%, speed 90%, size 70%, reach 135%, fade out 525 ms), smoke (strength 45%, reach 115%, end 730 ms, fade out 150 ms), settle (strength 130%, speed 195%, start 65 ms). Overall speed 100%, art starts 100 ms, art fade 195 ms.',
      'Duos pass, out then in: Edges inward (edge light 185%, detail 195%), light (strength 20%), glow (strength 115%, start -150 ms, width 95%), edge pulse (strength 15%), sparks (amount 155%, size 60%, reach 135%), slow motes (amount 155%, speed 105%, size 60%, reach 135%, fade out 800 ms), smoke (strength 30%, reach 115%, wind 5%, swirl 10%, end 730 ms, fade out 150 ms), settle (strength 130%, speed 195%, start 65 ms). Overall speed 100%, art starts 100 ms, art fade 195 ms.',
    ]);
  });
});
