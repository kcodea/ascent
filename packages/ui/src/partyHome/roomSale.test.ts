import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { seatsSold } from './roomSale';

const room = (id: string, ...m: [string, string][]) => ({ id, members: m.map(([userId, role]) => ({ userId, role })) });

/** R-VERSUS-ROOM-SELL-01, on the room players see (the party home). */
describe('a card that leaves its seat for the spectators', () => {
  it('is a sale, for each one that left and nobody else', () => {
    expect(seatsSold(room('r', ['a', 'p1'], ['b', 'p2'], ['c', 'spectator']), room('r', ['a', 'spectator'], ['b', 'p2'], ['c', 'spectator']))).toEqual([{ userId: 'a', seat: 'p1' }]);
  });
  it('is not one on entering a room, joining the stands, taking or swapping a seat, or leaving the room', () => {
    const now = room('r', ['a', 'spectator'], ['b', 'p3']);
    expect(seatsSold(null, now)).toEqual([]);
    expect(seatsSold(room('q', ['a', 'p1']), now)).toEqual([]);
    expect(seatsSold(room('r', ['b', 'p2']), now)).toEqual([]);
    expect(seatsSold(room('r', ['a', 'p1']), room('r'))).toEqual([]);
    expect(seatsSold(room('r', ['a', 'p1']), null)).toEqual([]);
  });
  it('the coins fly over the menu page, and only while they are in the air', () => {
    const at = (p: string): string => readFileSync(join(__dirname, '..', p), 'utf8');
    const css = at('styles.css'), fx = at('goldFountain/fountainFx.ts');
    const z = Number(/^body\.coins-over-menu \.pixifx \{ z-index: (\d+); \}/m.exec(css)![1]);
    expect(z).toBeGreaterThan(Number(/^\.titlescreen \{ position: fixed; inset: 0; z-index: (\d+);/m.exec(css)![1]));
    expect(fx).toMatch(/function close\(\): void \{[^}]*classList\.remove\(OVER_MENU\)/);
  });
  it('the party home plays it', () => {
    const src = readFileSync(join(__dirname, 'versusRoomHome.tsx'), 'utf8');
    expect(src).toContain('useRoomSales(root, room);');
    expect(src).toContain('saleDroppedAt(me2,');
  });
});
