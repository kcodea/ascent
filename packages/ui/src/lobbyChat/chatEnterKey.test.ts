// @vitest-environment jsdom
/**
 * R-LOBBY-CHAT-ENTER-01: on the game screen Enter never presses the last button clicked. It opens the chat (or does
 * nothing without one); fields and dialogs keep their own Enter.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isChatKey, isStrayEnter } from './LobbyChatPanel';

function keyOn(el: Element, key: string, extra: KeyboardEventInit = {}): KeyboardEvent {
  let ev!: KeyboardEvent;
  el.addEventListener('keydown', (e) => { ev = e as KeyboardEvent; }, { once: true });
  el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...extra }));
  return ev;
}

describe('R-LOBBY-CHAT-ENTER-01: Enter only opens chat', () => {
  it('Enter on a focused button (Refresh) is the chat key and a stray Enter, even with a focus ring', () => {
    document.body.innerHTML = '<button id="refresh">Refresh</button>';
    const b = document.getElementById('refresh')!;
    (b as HTMLButtonElement).focus();
    const e = keyOn(b, 'Enter');
    expect(isChatKey(e)).toBe(true);
    expect(isStrayEnter(e)).toBe(true);
  });
  it('fields and dialogs keep their Enter', () => {
    document.body.innerHTML = '<input id="i"/><div role="dialog"><button id="d">OK</button></div>';
    for (const id of ['i', 'd']) {
      const e = keyOn(document.getElementById(id)!, 'Enter');
      expect(isChatKey(e), id).toBe(false);
      expect(isStrayEnter(e), id).toBe(false);
    }
  });
  it('a modifier, or a key on no button, is not stray', () => {
    document.body.innerHTML = '<button id="b">x</button><div id="p">x</div>';
    expect(isStrayEnter(keyOn(document.getElementById('b')!, 'Enter', { ctrlKey: true }))).toBe(false);
    expect(isStrayEnter(keyOn(document.getElementById('p')!, 'Enter'))).toBe(false);
    expect(isStrayEnter(keyOn(document.getElementById('b')!, ' '))).toBe(false);
  });
  it('the panel cancels a stray Enter with or without a chat, and the focus-ring exception is gone', () => {
    const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'LobbyChatPanel.tsx'), 'utf8');
    expect(src).not.toMatch(/matches\(':focus-visible'\)/);
    expect((src.match(/isStrayEnter\(e\)\) e\.preventDefault\(\)/g) ?? []).length).toBe(2);
  });
});
