/**
 * R-PERF-FX-IMAGE-HELD-01: a committed effect's picture is on the GPU before its first play and stays there on desktop.
 * Measured before: the spell aim's orb sheet cost 11.8 ms inside a drag frame, again after every minute without an aim.
 */
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Renderer } from 'pixi.js';

const textures = new Map<string, { source: { autoGarbageCollect: boolean } } | null>();
vi.mock('./imageLibrary', async (orig) => ({
  ...(await orig<typeof import('./imageLibrary')>()),
  initImageLibrary: vi.fn(),
  ensureImageTexture: vi.fn((id: string) => {
    if (!textures.has(id)) textures.set(id, { source: { autoGarbageCollect: true } });
    return Promise.resolve(textures.get(id));
  }),
}));
// The committed files themselves: the registry drops a layer whose primitive is not registered, and none is here.
const files = import.meta.glob('./defs/*.json', { eager: true, import: 'default' }) as Record<string, { id: string; slot?: string; layers?: { params?: Record<string, unknown> }[] }>;
const committed = Object.values(files);
vi.mock('./fxDefs', () => ({ listDefs: () => committed }));

import { imageIdsInUse, imagePrewarmSteps } from './imagePrewarm';

const rendererWith = (initSource: (s: unknown) => void): Renderer => ({ texture: { initSource } }) as unknown as Renderer;

beforeEach(() => { textures.clear(); });

describe('imageIdsInUse', () => {
  it('finds every picture the committed defs draw, on the canvas their def plays on', () => {
    const everywhere = (['over', 'under', 'above'] as const).flatMap((s) => imageIdsInUse(s));
    const named = new Set(committed.flatMap((d) => [...JSON.stringify(d).matchAll(/"(image:[a-z0-9-]+)"/g)].map((m) => m[1]!)));
    expect(new Set(everywhere)).toEqual(named);
    expect(imageIdsInUse('over')).toContain('image:test-orb'); // the spell aim's cursor orb
  });

  it('keeps each canvas to its own defs, and lists a shared picture once', () => {
    const layer = (image: string) => ({ params: { image } });
    const defs = [{ layers: [layer('image:a'), layer('image:a'), layer('')] }, { slot: 'under', layers: [layer('image:b')] }];
    expect(imageIdsInUse('over', defs)).toEqual(['image:a']);
    expect(imageIdsInUse('under', defs)).toEqual(['image:b']);
    expect(imageIdsInUse('above', defs)).toEqual([]);
  });
});

describe('imagePrewarmSteps', () => {
  it('uploads every picture and holds it, so an idle minute cannot drop it', async () => {
    const init = vi.fn();
    for (const step of imagePrewarmSteps(rendererWith(init), 'over', false)) await step();
    expect(init.mock.calls.map((c) => c[0])).toEqual([...textures.values()].map((t) => t!.source));
    expect(textures.has('image:test-orb')).toBe(true);
    for (const [id, t] of textures) expect(t!.source.autoGarbageCollect, id).toBe(false);
  });

  it('never rejects: an undecodable picture or a dead context is left to its first play', async () => {
    textures.set('image:test-orb', null);
    const steps = imagePrewarmSteps(rendererWith(() => { throw new Error('context lost'); }), 'over', false);
    await expect(Promise.all(steps.map((s) => s()))).resolves.toBeDefined();
    for (const t of textures.values()) if (t) expect(t.source.autoGarbageCollect).toBe(true);
  });

  it('does nothing on a phone, or without a renderer', () => {
    expect(imagePrewarmSteps(rendererWith(vi.fn()), 'over', true)).toEqual([]);
    expect(imagePrewarmSteps(null, 'over', false)).toEqual([]);
  });
});

it('the spell aim orb, drawn at 48 px, ships as a 512 px sheet and not a 1024 px one', () => {
  const png = readFileSync(new URL('./defs/images/test-orb.png', import.meta.url));
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([512, 512]); // 4 x 4 frames of 128 px
});
