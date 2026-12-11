// @vitest-environment jsdom
/** The Snapshot Viewer's "Has rune" search (owner 2026-12-10): find runs by a rune the seat owned, beside the card search. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { RUNE_INDEX } from '@game/content';

vi.mock('../remoteBoards', async (orig) => ({ ...(await orig<typeof import('../remoteBoards')>()), supabaseClient: () => null }));
import { SnapshotViewer } from './SnapshotViewer';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root;
let host: HTMLElement;
beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root.render(<SnapshotViewer onClose={() => undefined} />));
});
afterEach(() => { act(() => root.unmount()); host.remove(); vi.unstubAllGlobals(); });

const flush = async (): Promise<void> => { await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
const box = (label: string): HTMLInputElement => document.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`)!;
function type(input: HTMLInputElement, text: string): void {
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
  act(() => { input.focus(); set.call(input, text); input.dispatchEvent(new Event('input', { bubbles: true })); });
}
const RUNE = RUNE_INDEX['rune_refrain']!;

describe('Snapshot Viewer: rune search', () => {
  it('suggests rune names, asks the rune endpoint for that rune id, and reports the runs that owned it', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ hits: { 'Kevin|warden|7': 3, 'Bee|indy|9': 1 } }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    type(box('Find runs that owned a rune'), RUNE.name.slice(0, 4));
    const list = document.querySelector('[role="listbox"][aria-label="Rune names"]')!;
    const opt = [...list.querySelectorAll<HTMLElement>('[role="option"]')].find((o) => o.textContent === RUNE.name)!;
    act(() => opt.click());
    await flush();
    await flush();
    expect(fetchMock).toHaveBeenCalledWith('/__snapedits/rune-search?ids=rune_refrain');
    expect(document.body.textContent).toContain(`2 runs owned ${RUNE.name}`);
  });
  it('keeps the card search beside it, with its own names and wording', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const input = box('Find runs that played a card');
    type(input, 'zzzz no such card');
    act(() => { input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); });
    await flush();
    expect(document.body.textContent).toContain('No card name contains "zzzz no such card".');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
