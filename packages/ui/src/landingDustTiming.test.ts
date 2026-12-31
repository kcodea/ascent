import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// THE LANDING DUST PUFFS OUT THE MOMENT A MINION LANDS (R-PRESENT-LANDING-DUST-01, owner 2026-12-02: "how can i have
// it puff out much quicker? it feels so delayed"). `puffOnBoard` waited 200 ms for the slide-into-slot Flip to settle
// before it measured the card, so the dust arrived late. It now fires on the next frame and reads the RESTING slot
// from layout (`restingCenterOf`, transform-immune), and the def's puffs are born already mostly grown.
const read = (p: string): string => readFileSync(fileURLToPath(new URL(p, import.meta.url)), 'utf8');
const recruit = read('./Recruit.tsx');
type Layer = { primitive: string; at?: number; params: Record<string, unknown> };
const def = JSON.parse(read('./fx/defs/landing-dust.json')) as { slot?: string; layers: { primitive: string; at?: number; params: Record<string, unknown> }[] };

describe('landing dust timing', () => {
  it('puffOnBoard fires on the next frame at the resting slot, with no settle wait', () => {
    const start = recruit.indexOf('const puffOnBoard = (uid: string): void => {');
    expect(start).toBeGreaterThan(0);
    const body = recruit.slice(start, recruit.indexOf('\n  };', start));
    expect(body).not.toMatch(/setTimeout/);
    expect(body).toMatch(/requestAnimationFrame\(/);
    expect(body).toMatch(/restingCenterOf\(el\)/);
    expect(body).not.toMatch(/getBoundingClientRect/); // a mid-slide rect would put the dust where the card was
  });

  // Owner 2026-12-31: "it leaves an imprint of the shape of the card that is empty when you sell quickly enough", then
  // "just do it behind the minion regardless". A hole cut in the dust shows the moment the card leaves it.
  it('is drawn behind the cards, with no card-shaped hole cut in it', () => {
    expect(def.slot).toBe('under');
    expect(def.layers.filter((l) => l.params.role === 'mask')).toEqual([]);
    for (const f of ['./Recruit.tsx', './useCombatReplay.ts', './choreo/channels/duosHandoff.ts', './hitClatter/playMoment.ts']) {
      const calls = read(f).split("playDef('landing-dust'").slice(1).map((c) => c.slice(0, c.indexOf(';')));
      expect(calls.length, f).toBeGreaterThan(0);
      for (const c of calls) expect(c, f).not.toMatch(/slot:/); // no call pulls it back in front of the cards
    }
  });

  it('the Versus room, which has no canvas behind its cards, plays the same dust with the hole kept', () => {
    const room = JSON.parse(read('./fx/defs/landing-dust-room.json')) as { layers: Layer[] };
    expect(room.layers[0]!.params.role).toBe('mask');
    expect(room.layers.slice(1)).toEqual(def.layers);
  });

  it('every smoke layer starts at once with its puffs born mostly grown', () => {
    const smoke = def.layers.filter((l) => l.primitive === 'smoke');
    expect(smoke.length).toBeGreaterThan(0);
    for (const l of smoke) {
      expect(l.at ?? 0).toBe(0);
      const curve = l.params.sizeCurve as [number, number][];
      expect(curve[0]![1]).toBeGreaterThanOrEqual(0.6);
    }
  });
});
