// @vitest-environment jsdom
/**
 * SETTINGS CONTROLS (owner asks 2026-10-08). Pins:
 *  - a setting's explanation is a note beside its control, never inside it;
 *  - an on/off setting is a toggle SWITCH row (role="switch", aria-checked; `.is-on` drives knob right / green),
 *    never a checkmark in the label;
 *  - Performance is ONE "Max frame rate" dropdown (a listbox), not a row of buttons; picking an option sets the cap
 *    and closes the list; a press outside closes it too.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act } from 'react';
import { mount, type Mounted } from './renderedText.mount';
import { PhSettings } from './partyHome/pages/PhSettings';
import { useGame } from './store';

let ui: Mounted | null = null;
const press = (el: Element | null | undefined): void => {
  act(() => { (el as HTMLElement).click(); });
};
const switchNamed = (root: ParentNode, label: string): HTMLButtonElement | null =>
  [...root.querySelectorAll<HTMLButtonElement>('button[role="switch"]')].find((b) => b.getAttribute('aria-label') === label) ?? null;

beforeEach(() => {
  localStorage.clear();
  useGame.setState({ showTitle: false, replaying: false, combatRampUp: false, showOpponentSkins: true, fpsCap: 0 });
});
afterEach(() => {
  ui?.unmount();
  ui = null;
  localStorage.clear();
});

describe('Settings controls', () => {
  it('on/off settings are switches with their note outside the button', () => {
    ui = mount(<PhSettings />);
    const ramp = switchNamed(ui.container, 'Auto-ramp speed');
    expect(ramp).not.toBeNull();
    expect(ramp!.getAttribute('aria-checked')).toBe('false');
    expect(ramp!.classList.contains('is-on')).toBe(false);
    expect(ramp!.textContent, 'the switch says only its state').toBe('Off');
    const row = ramp!.closest('.phs-row') ?? ramp!.closest('.phk-switchrow')!;
    expect(row.textContent).toMatch(/Long fights speed up/);
    expect(ramp!.textContent).not.toMatch(/Long fights speed up/);

    press(ramp);
    expect(useGame.getState().combatRampUp).toBe(true);
    const after = switchNamed(ui.container, 'Auto-ramp speed')!;
    expect(after.getAttribute('aria-checked')).toBe('true');
    expect(after.classList.contains('is-on')).toBe(true);

    ui.unmount();
    ui = mount(<PhSettings initialTab="cosmetics" />);
    const cos = switchNamed(ui.container, 'Show opponent cosmetics')!;
    expect(cos.getAttribute('aria-checked')).toBe('true');
    press(cos);
    expect(useGame.getState().showOpponentSkins).toBe(false);
  });

  it('Max frame rate is one dropdown: open, pick, closed; a press outside closes it', () => {
    ui = mount(<PhSettings initialTab="video" />);
    const trigger = (): HTMLButtonElement => [...ui!.container.querySelectorAll<HTMLElement>('.phs-row')].find((r) => r.querySelector('.phs-name')?.textContent === 'Max frame rate')!.querySelector<HTMLButtonElement>('.phk-select')!;
    const list = (): Element | null => document.querySelector('.phk-selectlist');
    expect(list()).toBeNull();

    press(trigger());
    const opts = [...document.querySelectorAll<HTMLElement>('.phk-selectlist [role="option"]')];
    expect(opts[0]!.textContent).toMatch(/^Display/);
    expect(opts.slice(1).map((o) => o.querySelector('.phk-seloptlbl')!.firstChild!.textContent)).toEqual(['60 FPS', '120 FPS', '144 FPS', '240 FPS', '360 FPS']);
    expect(opts[0]!.getAttribute('aria-selected')).toBe('true');

    press(opts[1]);
    expect(useGame.getState().fpsCap).toBe(60);
    expect(localStorage.getItem('ascent.fpscap')).toBe('60');
    expect(list()).toBeNull();
    expect(trigger().textContent).toContain('60 FPS');

    press(trigger());
    expect(list()).not.toBeNull();
    act(() => { document.querySelector('.phk-selectlayer')!.dispatchEvent(new Event('pointerdown', { bubbles: true })); });
    expect(list()).toBeNull();
  });
});
