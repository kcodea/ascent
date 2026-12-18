// @vitest-environment jsdom
/**
 * R-POSTGAME-PHONE-MEMORY-01 (owner 2026-12-18, the iPhone app: "it also crashed when the game ended and the doors closed").
 * The journey to the results is built behind the shut doors while the game just played is still in memory, so a phone takes
 * its light version, stands on the still picture and loads the smaller painting. A PC keeps all of it.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ lite: false, mounted: vi.fn(() => () => {}), prepare: vi.fn(() => ({ ready: Promise.resolve(null), drop: () => {} })) }));
vi.mock('../phoneArt', async (orig) => ({ ...(await orig<typeof import('../phoneArt')>()), get LITE_ART() { return h.lite; } }));
vi.mock('../locationReveal/atmosphereGl', () => ({ mountAtmosphere: h.mounted, warmAtmosphere: () => {}, dropAtmosphere: () => {}, setAtmosphereCovered: () => {}, syncAtmosphere: () => {} }));
vi.mock('../locationReveal/revealGl', async (orig) => ({ ...(await orig<typeof import('../locationReveal/revealGl')>()), prepareReveal: h.prepare }));

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { mount } from '../renderedText.mount';
import { TERYS_GATE } from '../locationReveal/locations';
import { PostGameGround, postGameJourney } from '../locationReveal/postGame';
import { dropLocationReveal, readyReveal, warmLocationReveal } from '../locationReveal/revealPlayer';

beforeEach(() => { h.mounted.mockClear(); h.prepare.mockClear(); vi.stubGlobal('createImageBitmap', () => Promise.reject(new Error('unused'))); });
afterEach(() => { dropLocationReveal(); vi.unstubAllGlobals(); });

it.each([[true, 0], [false, 1]])('phone %s: the living ground is drawn %i times, and the journey says which version it is', (lite, n) => {
  h.lite = lite;
  expect(postGameJourney({ lobby: undefined } as never, () => {})!.light).toBe(lite);
  const ui = mount(<PostGameGround location={TERYS_GATE} />);
  expect(document.querySelectorAll('.pg-location')).toHaveLength(1); // the still picture is always there
  expect(h.mounted).toHaveBeenCalledTimes(n);
  ui.unmount();
});

it('the light version never builds the 3D scene, at the doors or at the press', async () => {
  warmLocationReveal(TERYS_GATE, true);
  expect(await readyReveal(TERYS_GATE, true)).toBeNull();
  expect(h.prepare).not.toHaveBeenCalled();
  dropLocationReveal();
  warmLocationReveal(TERYS_GATE);
  expect(h.prepare).toHaveBeenCalledTimes(1);
});

it('the gate passes the choice on, and a phone never asks for the 3394 px master', () => {
  const read = (p: string): string => readFileSync(fileURLToPath(new URL(p, import.meta.url)), 'utf8');
  const gate = read('../rankedGate/RankedGate.tsx');
  expect(gate).toContain('warmLocationReveal(l, live.current?.opts?.reveal?.light)');
  expect(gate).toContain('readyReveal(req.location, cur?.opts?.reveal?.light)');
  const screen = read('./PostGameScreen.tsx');
  expect(screen).toContain("const SHARP = LITE_ART ? 'flat' : 'full';");
  expect(screen).not.toContain("locationArt(at.id, 'full')");
});
