import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// The game window's preload runs sandboxed (it cannot require a helper file), so the test runs the real file against a
// fake `electron`: a fake ipcRenderer that the test pushes messages into, and a contextBridge that captures the API.
const PRELOAD = path.join(path.dirname(fileURLToPath(import.meta.url)), 'preload.cjs');

interface Api {
  launcher: boolean;
  onEnter(cb: (p: { light: string; recedeMs: number; reducedFadeMs: number }) => void): () => void;
  onRecede(cb: () => void): () => void;
}

function loadPreload() {
  const ipc = Object.assign(new EventEmitter(), {
    sendSync: () => true,
    send: () => {},
    invoke: () => Promise.resolve(null),
  });
  let api: Api | null = null;
  const electron = { contextBridge: { exposeInMainWorld: (_name: string, a: Api) => { api = a; } }, ipcRenderer: ipc };
  const fakeRequire = (id: string) => {
    if (id !== 'electron') throw new Error(`a sandboxed preload cannot require ${id}`);
    return electron;
  };
  new Function('require', 'process', readFileSync(PRELOAD, 'utf8'))(fakeRequire, { argv: ['electron', '--ascent-launcher'] });
  /** A push from the main process. */
  const push = (channel: string, payload?: unknown) => ipc.emit(channel, {}, payload);
  return { api: api as unknown as Api, push };
}

const tick = () => new Promise<void>((r) => setTimeout(r, 0));

describe('preload: the launcher hand-off pushes are latched (IPC pushes are not buffered)', () => {
  it('a recede pushed before the page subscribed still reaches a later onRecede, asynchronously', async () => {
    const { api, push } = loadPreload();
    expect(api.launcher).toBe(true);
    push('ascent:recede');
    let calls = 0;
    api.onRecede(() => { calls++; });
    expect(calls).toBe(0); // never synchronously inside the subscribe call
    await tick();
    expect(calls).toBe(1);
  });

  it('an enter pushed early keeps its payload for a later onEnter', async () => {
    const { api, push } = loadPreload();
    push('ascent:enter', { light: '#fff', recedeMs: 600, reducedFadeMs: 200 });
    const got: unknown[] = [];
    api.onEnter((p) => got.push(p));
    await tick();
    expect(got).toEqual([{ light: '#fff', recedeMs: 600, reducedFadeMs: 200 }]);
  });

  it('live pushes reach subscribers once; an unsubscribed callback is never called, latched or live', async () => {
    const { api, push } = loadPreload();
    let live = 0;
    const offLive = api.onRecede(() => { live++; });
    push('ascent:recede');
    expect(live).toBe(1);
    await tick();
    expect(live).toBe(1); // a live push is not delivered a second time from the latch
    offLive();
    push('ascent:recede');
    expect(live).toBe(1);

    let late = 0;
    const offLate = api.onRecede(() => { late++; });
    offLate(); // gone before the latched delivery runs
    await tick();
    expect(late).toBe(0);

    let enters = 0;
    const offEnter = api.onEnter(() => { enters++; });
    push('ascent:enter', { light: 'x' });
    offEnter();
    push('ascent:enter', { light: 'y' });
    expect(enters).toBe(1);
  });

  it('without a push, a subscriber is not called', async () => {
    const { api } = loadPreload();
    let n = 0;
    api.onRecede(() => { n++; });
    api.onEnter(() => { n++; });
    await tick();
    expect(n).toBe(0);
  });
});
