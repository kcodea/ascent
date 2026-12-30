/**
 * A CARD LEAVING ITS SEAT FOR THE SPECTATORS IS A SALE (R-VERSUS-ROOM-SELL-01): the Gold counter's fountain of coins leaps from the seat
 * it left, for everyone in the room; from where I let go when I dragged my own card. The seat stays where it was (it is an open seat now),
 * so its box is read once, after the move. It plays over the page and blocks nothing.
 */
import { useLayoutEffect, useRef, type RefObject } from 'react';
import { playGoldFountainAt } from '../goldFountain/fountainFx';

interface Room { id: string; members: readonly { userId: string; role: string }[] }
interface Point { x: number; y: number }
let drop: (Point & { userId: string }) | null = null;
/** My own card was let go here: its coins come from this point. */
export function saleDroppedAt(userId: string, x: number, y: number): void { drop = { userId, x, y }; }

/** Who went from a seat to the stands between two rooms, and the seat each one left. A new room is not a sale. */
export function seatsSold(was: Room | null, now: Room | null): { userId: string; seat: string }[] {
  if (!was || !now || was.id !== now.id) return [];
  return now.members.flatMap((m) => {
    const seat = m.role === 'spectator' ? was.members.find((x) => x.userId === m.userId)?.role : undefined;
    return seat && seat !== 'spectator' ? [{ userId: m.userId, seat }] : [];
  });
}

export function useRoomSales(root: RefObject<HTMLElement>, room: Room | null): void {
  const last = useRef<Room | null>(null);
  useLayoutEffect(() => {
    const sold = seatsSold(last.current, room);
    last.current = room;
    for (const { userId, seat } of sold) {
      const mine = drop?.userId === userId ? drop : null;
      const r = mine ? null : root.current?.querySelector(`.vsr-s-${seat}`)?.getBoundingClientRect();
      if (mine) playGoldFountainAt(mine); else if (r && r.width > 0) playGoldFountainAt({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
    }
    drop = null;
  }, [root, room]);
}
