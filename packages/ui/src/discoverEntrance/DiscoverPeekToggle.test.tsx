// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { mount, type Mounted } from '../renderedText.mount';
import { sfx } from '../sfx';
import { useGame } from '../store';
import { DiscoverPeekToggle } from './DiscoverPeekToggle';
import { noteRefusedAction, onRefusedAction } from './offerNudge';

/** THE PEEK TOGGLE (owner ask 2026-09-25): one button, two states, no native tooltip. */
let m: Mounted | null = null;
afterEach(() => { m?.unmount(); m = null; });
const btn = (): HTMLButtonElement => m!.container.querySelector('button.disc-toggle.disc-peek') as HTMLButtonElement;

describe('the Discover peek toggle', () => {
  it('open: reads "Peek at board", not pressed, and is still (no light, no loop)', () => {
    m = mount(<DiscoverPeekToggle minimized={false} onToggle={() => {}} />);
    expect(btn().textContent).toBe('Peek at board');
    expect(btn().getAttribute('aria-pressed')).toBe('false');
    expect(btn().querySelector('.disc-ret-light')).toBeNull();
    expect(btn().querySelector('.disc-ret-warm')).toBeNull();
  });

  it('R-DISCOVER-RETURN-01: waiting, it reads "Return to Discover" with no count, and the light is on', () => {
    m = mount(<DiscoverPeekToggle minimized onToggle={() => {}} />);
    expect(btn().textContent).toBe('Return to Discover');
    expect(btn().getAttribute('aria-pressed')).toBe('true');
    for (const layer of ['halo', 'pulse', 'flare', 'warm', 'sheen']) expect(btn().querySelector(`.disc-ret-${layer}`), layer).not.toBeNull();
  });

  it('R-DISCOVER-RETURN-01: a refused Shop press flares it with one sound; the game\'s own dispatches and an open offer never do', () => {
    const pulse = vi.spyOn(sfx, 'pulse').mockImplementation(() => {});
    m = mount(<DiscoverPeekToggle minimized onToggle={() => {}} />);
    act(() => { noteRefusedAction('settleCombat'); noteRefusedAction('discover'); });
    expect(pulse).not.toHaveBeenCalled();
    act(() => { noteRefusedAction('roll'); noteRefusedAction('buy'); }); // two at once are one answer
    expect(pulse).toHaveBeenCalledTimes(1);
    m.unmount();
    m = mount(<DiscoverPeekToggle minimized={false} onToggle={() => {}} />);
    act(() => { noteRefusedAction('roll'); });
    expect(pulse).toHaveBeenCalledTimes(1);
    pulse.mockRestore();
  });

  it('R-DISCOVER-RETURN-01: the answer is a shake, and a greyed-out Shop button sets it off only for an offer that greys the Shop', () => {
    const pulse = vi.spyOn(sfx, 'pulse').mockImplementation(() => {});
    const moves: unknown[] = [];
    const proto = Element.prototype as unknown as { animate?: unknown };
    const real = proto.animate;
    proto.animate = function (this: Element, k: unknown) { if (this.classList.contains('disc-ret-body')) moves.push(k); };
    const shop = document.body.appendChild(document.createElement('div'));
    shop.innerHTML = '<button data-spec="refresh" disabled><i></i></button><button data-spec="freeze"></button><button disabled></button>';
    const press = (el: Element): void => { act(() => { el.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0 })); }); };
    m = mount(<DiscoverPeekToggle minimized onToggle={() => {}} />);
    press(shop.querySelector('i')!); // a plain Discover greys nothing: this one only lacks the Gold
    expect(pulse).not.toHaveBeenCalled();
    m.unmount();
    m = mount(<DiscoverPeekToggle minimized greysShop onToggle={() => {}} />);
    press(shop.children[1]!); press(shop.children[2]!);
    expect(pulse).not.toHaveBeenCalled();
    press(shop.querySelector('i')!);
    expect(pulse).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(moves)).toContain('translateX(-');
    expect(moves.length).toBe(1);
    shop.remove(); proto.animate = real; pulse.mockRestore();
  });

  it('R-DISCOVER-RETURN-01: the store reports a Shop action the run refused behind a waiting Discover, and only that', () => {
    const heard = vi.fn();
    const off = onRefusedAction(heard);
    const before = useGame.getState().run;
    useGame.setState({ run: { ...before, phase: 'recruit', embers: 10, discover: ['impscrap'] } });
    act(() => { useGame.getState().dispatch({ type: 'freeze' }); });
    expect(heard).toHaveBeenCalledTimes(1);
    useGame.setState({ run: { ...before, phase: 'recruit', embers: 10, discover: undefined } });
    act(() => { useGame.getState().dispatch({ type: 'freeze' }); });
    expect(heard).toHaveBeenCalledTimes(1);
    off();
    useGame.setState({ run: before });
  });

  it('R-DISCOVER-RETURN-01: the loops move opacity and transform only, and the button wears the shared pill look', () => {
    const css = readFileSync('packages/ui/src/discoverEntrance/discoverEntrance.css', 'utf8');
    const frames = [...css.matchAll(/@keyframes discRet\w+ \{((?:[^{}]*\{[^{}]*\})+)\s*\}/g)].map((x) => x[1]!);
    expect(frames.length).toBe(4);
    for (const f of frames) for (const [, prop] of f.matchAll(/([a-z-]+)\s*:/g)) expect(['opacity', 'transform']).toContain(prop);
    expect(css).toMatch(/\.disc-ret-plate \{[^}]*var\(--pill-plate\)/);
    expect(css).toMatch(/\.disc-ret-socket \{[^}]*button-socket\.webp/);
  });

  it('R-ANCIENT-PEEK-01: the Ancient pick reuses it, naming the Ancients and seated by its own class', () => {
    m = mount(<DiscoverPeekToggle minimized noun="Ancients" className="anc-peek" onToggle={() => {}} />);
    expect(btn().classList.contains('anc-peek')).toBe(true);
    expect(btn().querySelector('.disc-peek-label')?.textContent).toBe('Return to Ancients');
    expect(btn().getAttribute('aria-description')).toBe('Bring your Ancients back');
  });

  it('a click toggles; there is no native title tooltip and no em dash in the text', () => {
    let n = 0;
    m = mount(<DiscoverPeekToggle minimized={false} onToggle={() => { n++; }} />);
    act(() => { btn().click(); });
    expect(n).toBe(1);
    expect(m.container.querySelector('[title]')).toBeNull();
    expect(btn().textContent).not.toMatch(/—|--/);
  });
});
