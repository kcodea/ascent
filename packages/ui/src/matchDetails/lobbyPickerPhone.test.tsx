/**
 * @vitest-environment jsdom
 *
 * R-LOBBY-PICKER-VIEWER-01 on a phone (owner 2026-12-16: "remove the back to yours button"): no Back button over the
 * board; tapping the lit tile again, or the recorded player's own tile, goes back.
 */
import { afterEach, expect, it, vi } from 'vitest';
import { HEROES, type MatchDetails } from '@game/sim';
import { mount, type Mounted } from '../renderedText.mount';

vi.mock('../deviceClass', async (orig) => ({ ...(await orig<typeof import('../deviceClass')>()), isPhone: () => true }));
const { LobbyTiles, ShowingLine } = await import('./LobbyPicker');

const seat = (id: string, name: string, over = {}): MatchDetails['seats'][number] => ({ id, name, heroId: HEROES[0]!.id, health: 0, armor: 0, board: null, ...over });
const details = { v: 1, endRound: 13, placement: 1, eliminated: false, seats: [seat('me', 'IonLime', { self: true }), seat('s2', 'Orangez', { placement: 2, eliminatedRound: 13 }), seat('s3', 'Rooks', { placement: 3, eliminatedRound: 11 })] } as MatchDetails;

let ui: Mounted | null = null;
afterEach(() => { ui?.unmount(); ui = null; });

it('a phone names the picked board without a Back button, and the lit tile or the own tile goes back', () => {
  const onPick = vi.fn();
  ui = mount(<><ShowingLine seat={details.seats[1]!} details={details} onBack={() => {}} own /><LobbyTiles details={details} selectedId="s2" onPick={onPick} own /></>);
  expect(ui.container.querySelector('.lp-back')).toBeNull();
  expect(ui.container.querySelector('.lp-showing')?.textContent).toMatch(/^Orangez's board/);
  for (const id of ['s2', 'me', 's3']) ui.container.querySelector<HTMLElement>(`[data-seat="${id}"]`)!.click();
  expect(onPick.mock.calls.map((c) => c[0])).toEqual([null, null, 's3']);
});
