// @vitest-environment jsdom
/** R-PHONE-VERSION-01 (owner 2026-12-18: "how do i know what version im on"): a phone's Settings says which version is running. */
import { expect, it, vi } from 'vitest';

const device = vi.hoisted(() => ({ phone: false }));
vi.mock('../../deviceClass', async (orig) => ({ ...(await orig<typeof import('../../deviceClass')>()), isPhone: () => device.phone }));
vi.mock('../../remoteBoards', async (orig) => ({ ...(await orig<typeof import('../../remoteBoards')>()), remoteEnabled: () => false }));

import { mount } from '../../renderedText.mount';
import { PhSettings } from './PhSettings';

it.each([[true, `v${__APP_VERSION__}`], [false, undefined]])('phone %s: the version row reads %s', (phone, text) => {
  device.phone = phone;
  const ui = mount(<PhSettings />);
  expect(ui.container.querySelector('.phs-version')?.textContent).toBe(text);
  ui.unmount();
});
